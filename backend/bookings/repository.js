import { z } from "zod";
import { authorized, actions, unavailable } from "./stateMachine.js";
import { request, current } from "./service.js";
const filters = z.strictObject({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  day: z.iso.date().optional(),
  q: z.string().trim().max(100).default(""),
  status: z.string().max(32).default(""),
  view: z.enum(["all", "history", "agenda", "recent"]).default("all"),
  order: z.enum(["asc", "desc"]).default("desc"),
});
export async function list(db, user, input) {
  const { page, q, status, view, order, day } = filters.parse(input);
  const rows =
    await db.$queryRaw`select r.id,r.title,r.status,r.created_at,r.description,r.preferred_date::text as day,r.preferred_period,
 r.snapshot->>'category' category,r.snapshot->>'region' region,case when client_id=${user}::uuid then snapshot->>'professional' else snapshot->>'client' end peer,
 k.id booking_id,k.starts_at,k.ends_at,k.status booking_status,v.total::text total
 from rw_booking.service_requests r
 left join lateral(select * from rw_booking.service_bookings where request_id=r.id order by created_at desc limit 1) k on true
 left join lateral(select total from rw_booking.service_quotes where request_id=r.id order by version desc limit 1) v on true
 where ${user}::uuid in(client_id,professional_id) and (${status}::text='' or r.status=${status})
 and (${day ?? null}::date is null or (k.starts_at at time zone 'America/Recife')::date=${day ?? null}::date)
 and strpos(lower(concat_ws(' ',title,snapshot->>'category',snapshot->>'professional',snapshot->>'client')),lower(${q}::text))>0
 and case ${view}::text when 'history' then r.status in ('CANCELLED','REJECTED','EXPIRED','COMPLETED') when 'agenda' then k.id is not null else true end
 order by case when ${view}::text='agenda' then r.status in ('SCHEDULED','IN_PROGRESS','AWAITING_CONFIRMATION') end desc,
 case when ${view}::text='agenda' then k.starts_at end,
 case when ${order}::text='asc' then r.created_at end asc,r.created_at desc,r.id limit 13 offset ${(page - 1) * 12}::int`;
  const [overview] =
    view === "recent"
      ? await db.$queryRaw`select count(*) filter(where r.status='PENDING')::int pending,
 count(*) filter(where r.status='QUOTE_SENT')::int quotes,count(*) filter(where r.status='IN_PROGRESS')::int running,
 min(b.starts_at) filter(where r.status='SCHEDULED' and b.starts_at>now()) upcoming
 from rw_booking.service_requests r left join rw_booking.service_bookings b on b.request_id=r.id and b.status='CONFIRMED'
 where ${user}::uuid in(r.client_id,r.professional_id)`
      : [];
  return { rows: rows.slice(0, 12), more: rows.length > 12, overview };
}
export async function details(tx, user, id) {
  const r = await request(tx, user, id);
  const { booking, proposal } = await current(tx, id);
  const quotes =
    await tx.$queryRaw`select id,version,status,description,labor::text,materials::text,extra::text,total::text,duration,valid_until,created_at from rw_booking.service_quotes where request_id=${id}::uuid order by version desc`;
  const history =
    await tx.$queryRaw`select event_id,new_status,action,reason,created_at from rw_booking.service_status_history where request_id=${id}::uuid order by created_at`;
  const bookings =
    await tx.$queryRaw`select id,status,starts_at,ends_at from rw_booking.service_bookings where request_id=${id}::uuid order by created_at`;
  const { address, ...snapshot } = r.snapshot;
  return {
    id,
    title: r.title,
    description: r.description,
    day: r.day,
    period: r.preferred_period,
    profileId: r.profile_id,
    status: r.status,
    role: r.role,
    created_at: r.created_at,
    ...snapshot,
    address:
      r.role === "client" ||
      ["SCHEDULED", "IN_PROGRESS", "AWAITING_CONFIRMATION"].includes(r.status)
        ? address
        : undefined,
    quotes,
    history,
    bookings,
    booking,
    proposal: proposal
      ? {
          id: proposal.id,
          starts_at: proposal.starts_at,
          mine: proposal.actor === user,
        }
      : null,
    actions: actions(r.status, r.role)
      .filter(
        (a) => !a.startsWith("reschedule") || +booking?.starts_at > Date.now(),
      )
      .filter((a) =>
        a === "reschedule"
          ? !proposal
          : a.startsWith("reschedule/")
            ? proposal && proposal.actor !== user
            : true,
      ),
  };
}
export async function summary(db, user, period = 30) {
  if (!(await authorized(db, user))) return { bookingsEnabled: false };
  const days = z.coerce
    .number()
    .refine((n) => [1, 7, 30, 90].includes(n))
    .parse(period);
  const [m] = await db.$queryRaw`with cohort as (select r.*,
 exists(select 1 from rw_booking.service_status_history h where h.request_id=r.id and h.action='accept') accepted,
 exists(select 1 from rw_booking.service_bookings k where k.request_id=r.id) booked
 from rw_booking.service_requests r where professional_id=${user}::uuid and created_at>=(((now() at time zone 'America/Recife')::date-(${days}::int-1))::timestamp at time zone 'America/Recife')),
 quotes as (select q.status from rw_booking.service_quotes q join cohort r on r.id=q.request_id)
 select count(*)::int received,count(*) filter(where status='PENDING')::int pending,count(*) filter(where accepted)::int accepted,
 count(*) filter(where status='REJECTED')::int rejected,count(*) filter(where status='SCHEDULED')::int scheduled,
 count(*) filter(where status='QUOTE_SENT')::int waiting,count(*) filter(where status='IN_PROGRESS')::int running,
 count(*) filter(where status='COMPLETED')::int completed,count(*) filter(where status='CANCELLED')::int cancelled,
 count(*) filter(where booked and status in ('COMPLETED','CANCELLED'))::int settled,
 (select count(*)::int from quotes) sent,(select count(*)::int from quotes where status='ACCEPTED') approved,
 (select count(*)::int from quotes where status in ('ACCEPTED','REJECTED')) decided from cohort`;
  const rate = (n, d) => (d ? Math.round((n * 1000) / d) / 10 : null);
  const appointments =
    await db.$queryRaw`select b.id,r.id as "requestId",r.title,b.status,b.starts_at as "startsAt",b.ends_at as "endsAt" from rw_booking.service_bookings b join rw_booking.service_requests r on r.id=b.request_id where r.professional_id=${user}::uuid and b.status in ('CONFIRMED','IN_PROGRESS','AWAITING_CONFIRMATION') order by starts_at`;
  return {
    bookingsEnabled: true,
    appointments,
    totals: {
      ...m,
      acceptance: rate(m.accepted, m.accepted + m.rejected),
      approval: rate(m.approved, m.decided),
      completion: rate(m.completed, m.settled),
    },
  };
}
export async function resolve(tx, kind, id) {
  if (kind === "requests") return id;
  const [ref] =
    kind === "quotes"
      ? await tx.$queryRaw`select request_id from rw_booking.service_quotes where id=${id}::uuid`
      : await tx.$queryRaw`select request_id from rw_booking.service_bookings where id=${id}::uuid`;
  if (!ref) unavailable();
  return ref.request_id;
}
