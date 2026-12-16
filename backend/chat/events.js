import { z } from "zod";
import { randomUUID } from "node:crypto";
export const titles = {
  REQUEST_EXPIRED: "Solicitação expirada",
  QUOTE_EXPIRED: "Orçamento expirado",
  RESCHEDULE_PROPOSED: "Novo horário proposto",
  RESCHEDULE_REJECTED: "Alteração de horário recusada",
  NEW_MESSAGE: "Nova mensagem",
  REQUEST_CREATED: "Solicitação enviada",
  REQUEST_ACCEPTED: "Solicitação aceita",
  REQUEST_REJECTED: "Solicitação recusada",
  QUOTE_RECEIVED: "Orçamento recebido",
  QUOTE_ACCEPTED: "Orçamento aprovado",
  QUOTE_REJECTED: "Orçamento rejeitado",
  BOOKING_CREATED: "Serviço agendado",
  BOOKING_RESCHEDULED: "Agendamento alterado",
  BOOKING_REMINDER: "Lembrete de agendamento",
  SERVICE_STARTED: "Serviço iniciado",
  COMPLETION_REQUESTED: "Conclusão solicitada",
  SERVICE_COMPLETED: "Serviço concluído",
  SERVICE_CANCELLED: "Serviço cancelado",
  SYSTEM: "Aviso do sistema",
};
export function failure(status = 404) {
  throw Object.assign(new Error("chat"), { status });
}
export async function ensureConversation(tx, id, user) {
  const [link] =
    await tx.$queryRaw`select * from rw_chat.request_links where id=${id}::uuid and ${user}::uuid in (client_id,professional_id)`;
  if (!link) failure();
  const [c] =
    await tx.$queryRaw`insert into rw_chat.conversations(request_id) values(${id}::uuid) on conflict(request_id) do update set status=rw_chat.conversations.status returning id`;
  for (const u of [link.client_id, link.professional_id])
    await tx.$executeRaw`insert into rw_chat.conversation_participants(conversation_id,user_id) values(${c.id}::uuid,${u}::uuid) on conflict do nothing`;
  return c;
}
export async function enqueue(tx, c, type, key, except = null, due = null) {
  await tx.$executeRaw`insert into rw_chat.notification_outbox(aggregate_id,recipient,event_type,deduplication_key,available_at)
 select conversation_id,user_id,${type},${key},coalesce(${due}::timestamptz,now()) from rw_chat.conversation_participants where conversation_id=${c}::uuid and user_id is distinct from ${except}::uuid on conflict do nothing`;
}
// Only the booking/request service calls this, in its own transaction.
export async function serviceEvent(tx, input) {
  const { requestId, eventId, actor, type, startsAt } = z
    .object({
      requestId: z.uuid(),
      eventId: z.uuid(),
      actor: z.uuid(),
      type: z.enum(Object.keys(titles).filter((t) => t !== "NEW_MESSAGE")),
      startsAt: z.iso.datetime({ offset: true }).optional(),
    })
    .strict()
    .parse(input);
  const { id } = await ensureConversation(tx, requestId, actor);
  const inserted =
    await tx.$executeRaw`insert into rw_chat.messages(conversation_id,client_message_id,type,content) values(${id}::uuid,${eventId}::uuid,'SYSTEM',${titles[type]}) on conflict do nothing`;
  if (!inserted) return id;
  const closed = [
    "REQUEST_REJECTED",
    "REQUEST_EXPIRED",
    "SERVICE_CANCELLED",
    "SERVICE_COMPLETED",
  ].includes(type);
  await tx.$executeRaw`update rw_chat.conversations set last_message_at=now(),status=case when ${closed} then 'CLOSED' else status end,closed_at=case when ${closed} then now() else closed_at end where id=${id}::uuid`;
  await enqueue(tx, id, type, eventId);
  if (
    closed ||
    type === "SERVICE_STARTED" ||
    ["BOOKING_CREATED", "BOOKING_RESCHEDULED"].includes(type)
  ) {
    await tx.$executeRaw`update rw_chat.notification_outbox set processed_at=now(),last_error='cancelled' where aggregate_id=${id}::uuid and event_type='BOOKING_REMINDER' and processed_at is null`;
    if (!closed && type.startsWith("BOOKING_") && startsAt)
      for (const hours of [24, 1]) {
        const due = new Date(Date.parse(startsAt) - hours * 3600000);
        if (due > Date.now())
          await enqueue(
            tx,
            id,
            "BOOKING_REMINDER",
            eventId + ":" + hours,
            null,
            due,
          );
      }
  }
  return id;
}
export const options = z
  .object({
    messages: z.boolean(),
    requests: z.boolean(),
    quotes: z.boolean(),
    bookings: z.boolean(),
    reminders: z.boolean(),
    browser: z.boolean(),
  })
  .partial()
  .strict();
function group(t) {
  if (t.startsWith("RESCHEDULE_")) return "bookings";
  return t === "NEW_MESSAGE"
    ? "messages"
    : t === "BOOKING_REMINDER"
      ? "reminders"
      : t.split("_")[0].toLowerCase() + "s";
}
export async function processOne(db, broadcast) {
  let job;
  try {
    return await db.$transaction(async (tx) => {
      [job] =
        await tx.$queryRaw`select * from rw_chat.notification_outbox where processed_at is null and attempts<8 and available_at<=now() order by available_at limit 1 for update skip locked`;
      if (!job) return false;
      const {
        aggregate_id: c,
        recipient: u,
        event_type: t,
        deduplication_key: k,
        id,
      } = job;
      const [p] =
        await tx.$queryRaw`select r.service, pref.chat_options,cp.muted_until>now() muted from rw_chat.conversation_participants cp join rw_chat.conversations cv on cv.id=cp.conversation_id join rw_chat.request_links r on r.id=cv.request_id left join public.user_preferences pref on pref.user_id=cp.user_id where cp.conversation_id=${c}::uuid and cp.user_id=${u}::uuid`;
      const mandatory = [
        "SYSTEM",
        "SERVICE_CANCELLED",
        "BOOKING_RESCHEDULED",
        "BOOKING_CREATED",
        "SERVICE_STARTED",
        "SERVICE_COMPLETED",
        "COMPLETION_REQUESTED",
        "QUOTE_ACCEPTED",
        "REQUEST_ACCEPTED",
      ].includes(t);
      if (
        titles[t] &&
        (mandatory ||
          (!(t === "NEW_MESSAGE" && p.muted) &&
            p.chat_options?.[group(t)] !== false))
      )
        await tx.$executeRaw`insert into rw_chat.notifications(user_id,type,title,body,resource_id,deduplication_key) values(${u}::uuid,${t},${titles[t]},${p.service},${c}::uuid,${k}) on conflict do nothing`;
      await tx.$executeRaw`update rw_chat.notification_outbox set processed_at=now(),last_error=null where id=${id}::uuid`;
      // PostgreSQL delivers the private broadcast only on commit.
      await broadcast(tx, { user: u, id, type: t });
      return true;
    });
  } catch (e) {
    if (!job) throw e;
    await db.$executeRaw`update rw_chat.notification_outbox set attempts=attempts+1,last_error='dispatch', available_at=now()+interval '2 seconds'*power(2,attempts) where id=${job.id}::uuid and attempts=${job.attempts} and processed_at is null`;
    console.warn("Falha na outbox", job.id, job.attempts + 1);
    return false;
  }
}
export const changed = (tx, c, type = "conversation.updated") =>
  enqueue(tx, c, type, randomUUID());
