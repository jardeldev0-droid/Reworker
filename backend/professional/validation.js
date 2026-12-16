import { z } from "zod";
export const fail = (status = 404, message = "Recurso indisponível.") => {
  throw Object.assign(new Error(message), { professional: true, status });
};
export const uuid = z.uuid();
const text = (n) => z.string().trim().max(n);
const money = z.string().regex(/^(0|[1-9]\d{0,9})(\.\d{1,2})?$/);
export const profile = z
  .strictObject({
    display_name: text(80)
      .min(2)
      .regex(/^[\p{L} .'-]+$/u),
    bio: text(1500),
    experience_years: z.int().min(0).max(100),
    hourly_rate: money.nullable(),
    primary_category_id: uuid.nullable(),
    onboarding_step: z.int().min(1).max(7),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0);
export const status = z.strictObject({
  status: z.enum(["AVAILABLE", "BUSY", "OFFLINE"]),
});
const fields = z.strictObject({
  category_id: uuid,
  description: text(1200).min(2),
  pricing: z.enum(["STARTING", "HOURLY", "FIXED", "QUOTE"]),
  base_price: money.nullable(),
  is_active: z.boolean(),
});
export const service = (v) =>
  fields
    .refine((s) => (s.pricing === "QUOTE") === (s.base_price === null))
    .parse(v);
export const artwork = z.strictObject({
  title: text(120).min(1),
  description: text(2000).default(""),
});
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const span = z.strictObject({
  start: clock,
  end: z.union([clock, z.literal("24:00")]),
});
export const week = z
  .array(span.extend({ weekday: z.int().min(0).max(6) }))
  .max(70)
  .transform((rows) =>
    rows.sort(
      (a, b) => a.weekday - b.weekday || a.start.localeCompare(b.start),
    ),
  )
  .refine((rows) =>
    rows.every(
      (r, i) =>
        r.start < r.end &&
        (!i || r.weekday !== rows[i - 1].weekday || r.start >= rows[i - 1].end),
    ),
  );
export const exception = span
  .extend({
    day: z.iso.date(),
    type: z.enum(["UNAVAILABLE", "EXTRA_AVAILABILITY"]),
    reason: text(200).default(""),
  })
  .refine((r) => r.start < r.end);
export const page = z
  .object({
    q: text(100),
    city: text(100),
    state: z
      .string()
      .regex(/^[a-zA-Z]{2}$/)
      .transform((s) => s.toUpperCase()),
    category: uuid,
    experience: z.coerce.number().int().min(0).max(100),
    minPrice: money,
    maxPrice: money,
    availability: z.enum(["AVAILABLE", "BUSY", "OFFLINE"]),
    sort: z.enum(["price", "experience", "name"]),
  })
  .partial()
  .extend({
    page: z.coerce.number().int().min(1).max(1000).default(1),
    limit: z.coerce.number().int().min(1).max(40).default(12),
  })
  .refine(
    (x) =>
      !x.minPrice || !x.maxPrice || Number(x.minPrice) <= Number(x.maxPrice),
  );
export function progress(p) {
  const active = p.services.filter((s) => s.is_active);
  const checks = [
    [!!p.photo, 10, "Adicionar uma foto", 1],
    [!!p.display_name, 10, "Definir nome público", 1],
    [!!p.bio?.trim(), 15, "Escrever apresentação", 2],
    [p.experience_years != null, 10, "Informar experiência", 2],
    [
      active.some((s) => s.category_id === p.primary_category_id),
      15,
      "Ativar a especialidade principal em Serviços",
      3,
    ],
    [
      active.some(
        (s) => s.description && (s.pricing === "QUOTE" || s.base_price != null),
      ),
      15,
      "Cadastrar serviço e preço",
      3,
    ],
    [p.areas.some((a) => a.isActive), 10, "Ativar uma região", 4],
    [!!p.week.length, 10, "Definir horários", 5],
    [!!p.portfolio.length, 5, "Adicionar um trabalho", 6],
  ];
  const pending = checks
    .filter(([ok]) => !ok)
    .map(([, weight, label, step]) => ({ weight, label, step }));
  const ready = checks.slice(1, 8).every(([ok]) => ok);
  return {
    percent: 100 - pending.reduce((n, x) => n + x.weight, 0),
    pending,
    ready,
    state:
      ready && p.is_published && p.eligible
        ? "Publicado"
        : p.disabled_at
          ? "Desativado"
          : !ready
            ? "Incompleto"
            : p.review_requested_at
              ? "Publicação pendente"
              : "Pronto para revisão",
  };
}
