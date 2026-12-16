import { z } from "zod";
import { fail } from "../professional/validation.js";
import { allowed } from "../chat/routes.js";
export const enabled = () =>
  process.env.BOOKINGS_MODE === "synthetic" &&
  process.env.CHAT_MODE === "synthetic" &&
  process.env.NODE_ENV !== "production";
export const authorized = (db, user) => enabled() && allowed(db, user);
export function ensure(
  value,
  status = 409,
  message = "Esta ação não está mais disponível. Atualize os dados.",
) {
  if (!value) fail(status, message);
  return value;
}
export const unavailable = () => fail(404, "Contratação indisponível.");
const rules = {
  accept: ["professional", "PENDING", "ACCEPTED", "REQUEST_ACCEPTED"],
  reject: ["professional", "PENDING", "REJECTED", "REQUEST_REJECTED"],
  expire: ["system", "PENDING", "EXPIRED", "REQUEST_EXPIRED"],
  quotes: [
    "professional",
    "ACCEPTED QUOTE_SENT",
    "QUOTE_SENT",
    "QUOTE_RECEIVED",
  ],
  "quote-accept": ["client", "QUOTE_SENT", "QUOTE_ACCEPTED", "QUOTE_ACCEPTED"],
  "quote-reject": ["client", "QUOTE_SENT", "ACCEPTED", "QUOTE_REJECTED"],
  "quote-expire": ["system", "QUOTE_SENT", "ACCEPTED", "QUOTE_EXPIRED"],
  booking: ["client", "QUOTE_ACCEPTED", "SCHEDULED", "BOOKING_CREATED"],
  reschedule: ["both", "SCHEDULED", "SCHEDULED", "RESCHEDULE_PROPOSED"],
  "reschedule/accept": [
    "both",
    "SCHEDULED",
    "SCHEDULED",
    "BOOKING_RESCHEDULED",
  ],
  "reschedule/reject": [
    "both",
    "SCHEDULED",
    "SCHEDULED",
    "RESCHEDULE_REJECTED",
  ],
  start: ["professional", "SCHEDULED", "IN_PROGRESS", "SERVICE_STARTED"],
  "request-completion": [
    "professional",
    "IN_PROGRESS",
    "AWAITING_CONFIRMATION",
    "COMPLETION_REQUESTED",
  ],
  "confirm-completion": [
    "client",
    "AWAITING_CONFIRMATION",
    "COMPLETED",
    "SERVICE_COMPLETED",
  ],
  cancel: [
    "both",
    "PENDING ACCEPTED QUOTE_SENT QUOTE_ACCEPTED SCHEDULED",
    "CANCELLED",
    "SERVICE_CANCELLED",
  ],
};
export function transition(status, role, action) {
  const [who, from, next, type] = rules[action];
  ensure(who === "both" || role === who, 403, "Ação não autorizada.");
  ensure(from.split(" ").includes(status));
  return { next, type };
}
export const actions = (status, role) =>
  Object.keys(rules).filter((k) => {
    const [who, from] = rules[k];
    return (who === "both" || who === role) && from.split(" ").includes(status);
  });
const description = z.string().trim().min(5).max(2000);
const amount = z.string().regex(/^(0|[1-9]\d{0,8})(\.\d{1,2})?$/);
const instant = z.iso.datetime({ offset: true });
export const createInput = z.strictObject({
  profileId: z.uuid(),
  serviceId: z.uuid(),
  addressId: z.uuid(),
  title: z.string().trim().min(3).max(100),
  description,
  day: z.iso.date().optional(),
  period: z.enum(["Manhã", "Tarde", "Noite"]).optional(),
  key: z.uuid(),
});
export const inputs = {
  quotes: z.strictObject({
    description,
    labor: amount,
    materials: amount,
    extra: amount,
    duration: z.number().int().min(15).max(720),
    validUntil: instant,
    previous: z.uuid().nullable(),
  }),
  booking: z.strictObject({ startsAt: instant }),
  reschedule: z.strictObject({ startsAt: instant }),
  "reschedule/accept": z.strictObject({ proposal: z.uuid() }),
  "reschedule/reject": z.strictObject({ proposal: z.uuid() }),
  reject: z.strictObject({ reason: z.string().trim().max(350).optional() }),
  cancel: z.strictObject({ reason: z.string().trim().min(3).max(350) }),
};
export const empty = z.strictObject({});
export const dayOf = (date) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Recife" }).format(
    new Date(date),
  );
