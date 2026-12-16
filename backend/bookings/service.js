import { createHash } from "node:crypto";
import { catalog } from "../professional/repository.js";
import { media } from "../professional/media.js";
import { serviceEvent } from "../chat/events.js";
import {
  ensure,
  unavailable,
  transition,
  dayOf,
  enabled,
} from "./stateMachine.js";
import { slots } from "./availability.js";

export const lockProfile = async (tx, id) =>
  (
    await tx.$queryRaw`select id,user_id from professional_profiles where id=${id}::uuid for update`
  )[0] ?? unavailable();
export async function request(tx, user, id, lock = false) {
  const [r] = await tx.$queryRaw`select r.*,r.preferred_date::text as day
  from rw_booking.service_requests r join users u on u.id=${user}::uuid and u.is_active
  where r.id=${id}::uuid and ((u.id=r.client_id and u.role='CLIENT') or (u.id=r.professional_id and u.role='PROFESSIONAL'))`;
  if (!r) unavailable();
  if (lock) {
    await lockProfile(tx, r.profile_id);
    // A concurrent transaction can commit while we wait for the profile.
    const [fresh] =
      await tx.$queryRaw`select status from rw_booking.service_requests where id=${id}::uuid for update`;
    r.status = fresh.status;
  }
  r.role = user === r.client_id ? "client" : "professional";
  return r;
}
async function record(
  tx,
  r,
  actor,
  action,
  next,
  type,
  reason = null,
  startsAt,
) {
  const [h] =
    await tx.$queryRaw`insert into rw_booking.service_status_history(request_id,previous_status,new_status,actor,action,reason)
 values(${r.id}::uuid,${r.status},${next},${action.endsWith("expire") ? null : actor}::uuid,${action},${reason}) returning event_id`;
  await tx.$executeRaw`update rw_booking.service_requests set status=${next} where id=${r.id}::uuid`;
  await serviceEvent(tx, {
    requestId: r.id,
    eventId: h.event_id,
    actor,
    type,
    startsAt,
  });
  return { id: r.id, status: next };
}
export async function create(tx, user, b) {
  const fingerprint = createHash("sha256")
    .update(JSON.stringify(b))
    .digest("hex");
  const p = await lockProfile(tx, b.profileId);
  const [prior] =
    await tx.$queryRaw`select id,status,fingerprint from rw_booking.service_requests where client_id=${user}::uuid and idempotency_key=${b.key}::uuid`;
  if (prior) {
    ensure(prior.fingerprint === fingerprint);
    return { id: prior.id, status: prior.status };
  }
  ensure(!b.day || b.day >= dayOf(Date.now()), 400, "Data no passado.");
  const [eligible] = await catalog(
    tx,
    media(tx, null),
    { page: 1, limit: 1 },
    p.id,
  );
  if (!eligible) unavailable();
  const [r] =
    await tx.$queryRaw`insert into rw_booking.service_requests(client_id,professional_id,profile_id,service_id,category_id,address_id,title,description,snapshot,preferred_date,preferred_period,idempotency_key,fingerprint)
 select u.id,t.user_id,p.id,s.id,c.id,a.id,${b.title},${b.description},
 jsonb_build_object('client',split_part(u.name,' ',1),'professional',p.display_name,'category',c.name,'service',s.description,'price',s.base_price::text,'region',a.city||' / '||a.state,
 'address',jsonb_build_object('street',a.street,'number',a.number,'complement',a.complement,'neighborhood',a.neighborhood,'city',a.city,'state',a.state,'zip',a.zip_code)),
 ${b.day ?? null}::date,${b.period ?? null},${b.key}::uuid,${fingerprint}
 from users u join addresses a on a.user_id=u.id
 join professional_profiles p on p.id=${p.id}::uuid join rw_chat.synthetic_users t on t.user_id=p.user_id
 join professional_services s on s.professional_id=p.id join service_categories c on c.id=s.category_id
 where u.id=${user}::uuid and u.role='CLIENT' and u.is_active and a.id=${b.addressId}::uuid
 and s.id=${b.serviceId}::uuid and s.is_active and c.is_active and nullif(trim(s.description),'') is not null and (s.base_price is not null or s.pricing='QUOTE')
 and exists(select 1 from professional_service_areas ar where ar.professional_id=p.id and ar.is_active and gis.st_dwithin(ar.center_location,a.location,ar.radius_km*1000))
 returning id,snapshot`;
  ensure(
    r,
    422,
    "Confira o serviço e o endereço georreferenciado na área de atendimento.",
  );
  await tx.$executeRaw`insert into rw_chat.request_links(id,client_id,professional_id,service) values(${r.id}::uuid,${user}::uuid,${p.user_id}::uuid,${r.snapshot.category})`;
  return record(
    tx,
    { ...r, status: null },
    user,
    "create",
    "PENDING",
    "REQUEST_CREATED",
  );
}
export async function current(tx, id) {
  const [quote] =
    await tx.$queryRaw`select *,total::text as amount from rw_booking.service_quotes where request_id=${id}::uuid order by version desc limit 1`;
  const [booking] =
    await tx.$queryRaw`select * from rw_booking.service_bookings where request_id=${id}::uuid and status in ('CONFIRMED','IN_PROGRESS','AWAITING_CONFIRMATION')`;
  const [proposal] = booking
    ? await tx.$queryRaw`select * from rw_booking.reschedules where booking_id=${booking.id}::uuid and status='PENDING'`
    : [];
  return { quote, booking, proposal };
}
export async function act(tx, user, id, action, b = {}, target) {
  const r = await request(tx, user, id, true);
  const { quote: q, booking: k, proposal: p } = await current(tx, id);
  const now = Date.now();
  const expiry =
    r.status === "PENDING" && +r.expires_at <= now
      ? "expire"
      : r.status === "QUOTE_SENT" && +q.valid_until <= now
        ? "quote-expire"
        : null;
  if (action === "check" && !expiry) return;
  const expired = !!expiry && action !== "check";
  if (expiry) action = expiry;
  const { next, type } = transition(
    r.status,
    expiry ? "system" : r.role,
    action,
  );
  let startsAt;
  if (action === "quotes") {
    ensure((q?.id ?? null) === b.previous);
    ensure(Date.parse(b.validUntil) > now, 400, "Informe uma validade futura.");
    if (q?.status === "PENDING")
      await tx.$executeRaw`update rw_booking.service_quotes set status='SUPERSEDED',decided_at=now() where id=${q.id}::uuid`;
    await tx.$executeRaw`insert into rw_booking.service_quotes(request_id,version,description,labor,materials,extra,duration,valid_until)
 values(${id}::uuid,${(q?.version ?? 0) + 1}::int,${b.description},${b.labor}::numeric,${b.materials}::numeric,${b.extra}::numeric,${b.duration}::int,${b.validUntil}::timestamptz)`;
  }
  if (action.startsWith("quote-")) {
    ensure(q.status === "PENDING" && (expiry || q.id === target));
    const state = expiry
      ? "EXPIRED"
      : action === "quote-accept"
        ? "ACCEPTED"
        : "REJECTED";
    ensure(
      await tx.$executeRaw`update rw_booking.service_quotes set status=${state},decided_at=now() where id=${q.id}::uuid and (${!!expiry} or valid_until>clock_timestamp())`,
    );
  }
  if (action.startsWith("reschedule")) {
    ensure(k?.id === target && +k.starts_at > now);
    if (action === "reschedule") ensure(!p);
    else {
      ensure(p && p.actor !== user && p.id === b.proposal);
      await tx.$executeRaw`update rw_booking.reschedules set status=${action.endsWith("accept") ? "ACCEPTED" : "REJECTED"} where id=${p.id}::uuid`;
    }
  }
  if (["booking", "reschedule", "reschedule/accept"].includes(action)) {
    const date = new Date(b.startsAt ?? p.starts_at);
    const free = await slots(tx, r, dayOf(date), q.duration);
    const chosen = free.find((s) => +s.starts_at === +date);
    ensure(
      chosen && +date !== +k?.starts_at,
      409,
      "Horário indisponível. Escolha outro.",
    );
    startsAt = date.toISOString();
    if (action === "reschedule") {
      await tx.$executeRaw`insert into rw_booking.reschedules(booking_id,actor,starts_at) values(${k.id}::uuid,${user}::uuid,${date})`;
    } else {
      if (k)
        await tx.$executeRaw`update rw_booking.service_bookings set status='RESCHEDULED' where id=${k.id}::uuid`;
      await tx.$executeRaw`insert into rw_booking.service_bookings(request_id,quote_id,profile_id,starts_at,ends_at) values(${id}::uuid,${q.id}::uuid,${r.profile_id}::uuid,${date},${chosen.ends_at})`;
    }
  }
  if (action === "start")
    ensure(
      k?.status === "CONFIRMED" && +k.starts_at <= now && now < +k.ends_at,
      409,
      "Inicie durante o horário reservado.",
    );
  if (action === "cancel") {
    await tx.$executeRaw`insert into rw_booking.service_cancellations(request_id,booking_id,actor,reason,previous_status) values(${id}::uuid,${k?.id ?? null}::uuid,${user}::uuid,${b.reason},${r.status})`;
    await tx.$executeRaw`update rw_booking.service_quotes set status='SUPERSEDED',decided_at=now() where request_id=${id}::uuid and status='PENDING'`;
  }
  if (
    k &&
    ["cancel", "start", "request-completion", "confirm-completion"].includes(
      action,
    )
  ) {
    await tx.$executeRaw`update rw_booking.service_bookings set status=${next} where id=${k.id}::uuid`;
    if (p)
      await tx.$executeRaw`update rw_booking.reschedules set status='CANCELLED' where id=${p.id}::uuid`;
  }
  const result = await record(
    tx,
    r,
    expiry ? r.client_id : user,
    action,
    next,
    type,
    expiry ? null : b.reason,
    startsAt,
  );
  return expired ? { expired: true } : result;
}
export async function expireDue(db) {
  if (!enabled()) return;
  const due =
    await db.$queryRaw`select r.id,r.client_id from rw_booking.service_requests r where (status='PENDING' and expires_at<=now()) or
 (status='QUOTE_SENT' and exists(select 1 from rw_booking.service_quotes q where q.request_id=r.id and q.status='PENDING' and q.valid_until<=now())) limit 50`;
  for (const r of due)
    await db.$transaction((tx) => act(tx, r.client_id, r.id, "check"));
}
