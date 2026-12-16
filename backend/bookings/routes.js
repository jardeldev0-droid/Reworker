import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { createHash } from "node:crypto";
import { media, upload } from "../professional/media.js";
import {
  authorized,
  unavailable,
  createInput,
  ensure,
  inputs,
  empty,
} from "./stateMachine.js";
import { request, create, act, current } from "./service.js";
import { list, details, resolve } from "./repository.js";
import { slots } from "./availability.js";

const bucket = "service-request-attachments";
export function bookingRoutes(db, files = media(db)) {
  const router = Router();
  const guard = async (req, res, next) => {
    const u = req.userId;
    if (!(await authorized(db, u)))
      return res.status(403).json({
        message:
          "Contratações disponíveis apenas para contas de teste autorizadas.",
      });
    const [account] =
      await db.$queryRaw`select role::text from users where id=${u}::uuid and is_active`;
    if (!account) return res.status(403).json({ message: "Conta sem acesso." });
    req.customer = account.role === "CLIENT";
    if (!req.customer && account.role !== "PROFESSIONAL")
      return res.sendStatus(403);
    next();
  };
  const limit = rateLimit({
    windowMs: 60000,
    limit: 120,
    keyGenerator: (req) => req.userId,
    message: { message: "Aguarde um minuto." },
  });
  const route = (method, path, fn, ...middleware) =>
    router[method](path, limit, guard, ...middleware, async (req, res) => {
      const result = await fn(
        req.userId,
        req.params.id ? z.uuid().parse(req.params.id) : null,
        req,
      );
      if (result?.expired)
        return res
          .status(409)
          .json({ message: "O prazo expirou. Confira o histórico." });
      res.json(result);
    });
  router.get("/booking-access", async (req, res) =>
    res.json({ enabled: await authorized(db, req.userId) }),
  );
  route("get", "/requests/options", async (u, id, req) => {
    ensure(req.customer, 403);
    const addresses =
      await db.$queryRaw`select id,street,number,city,state from addresses where user_id=${u}::uuid and location is not null`;
    const services =
      await db.$queryRaw`select s.id,p.id as profile,p.display_name,c.name,s.description from professional_profiles p
 join rw_chat.synthetic_users t on t.user_id=p.user_id join users us on us.id=p.user_id
 join professional_services s on s.professional_id=p.id join service_categories c on c.id=s.category_id
 where p.is_published and p.verification_status='VERIFIED' and p.safety_approved_at is not null and p.disabled_at is null and us.is_active and us.role='PROFESSIONAL'
 and s.is_active and c.is_active and nullif(trim(s.description),'') is not null and (s.pricing='QUOTE' or s.base_price is not null)
 and p.display_name is not null and nullif(trim(p.bio),'') is not null and p.experience_years is not null
 and exists(select 1 from professional_availability w where w.professional_id=p.id)
 and exists(select 1 from professional_services x join service_categories k on k.id=x.category_id where x.professional_id=p.id and x.category_id=p.primary_category_id and x.is_active and k.is_active)
 and exists(select 1 from professional_service_areas a where a.professional_id=p.id and a.is_active)
 order by p.display_name,c.name`;
    return { addresses, services };
  });
  route("post", "/requests", (u, id, req) => {
    ensure(req.customer, 403);
    const b = createInput.parse(req.body);
    return db.$transaction((tx) => create(tx, u, b));
  });
  route("get", "/requests", (u, id, req) => list(db, u, req.query));
  route("get", "/bookings", (u, id, req) =>
    list(db, u, { ...req.query, view: "agenda" }),
  );
  for (const kind of ["requests", "bookings", "quotes"]) {
    route("get", "/" + kind + "/:id", async (u, id) =>
      db.$transaction(async (tx) => {
        const data = await details(tx, u, await resolve(tx, kind, id));
        return kind === "requests"
          ? data
          : (data[kind].find((x) => x.id === id) ?? unavailable());
      }),
    );
    const operations =
      kind === "requests"
        ? [
            "accept",
            "reject",
            "cancel",
            "start",
            "request-completion",
            "confirm-completion",
            "quotes",
            "booking",
          ]
        : kind === "quotes"
          ? ["accept", "reject"]
          : ["reschedule", "reschedule/accept", "reschedule/reject"];
    for (const op of operations) {
      const action = kind === "quotes" ? "quote-" + op : op;
      route("post", "/" + kind + "/:id/" + op, (u, id, req) => {
        const b = (inputs[action] ?? empty).parse(req.body ?? {});
        return db.$transaction(async (tx) =>
          act(tx, u, await resolve(tx, kind, id), action, b, id),
        );
      });
    }
  }
  for (const part of ["quotes", "history"])
    route(
      "get",
      "/requests/:id/" + part,
      async (u, id) => (await details(db, u, id))[part],
    );
  route("get", "/professionals/:id/available-slots", async (u, id, req) => {
    const { requestId, day } = z
      .strictObject({ requestId: z.uuid(), day: z.iso.date() })
      .parse(req.query);
    const r = await request(db, u, requestId);
    ensure(
      r.profile_id === id && ["QUOTE_ACCEPTED", "SCHEDULED"].includes(r.status),
    );
    const { quote, booking } = await current(db, r.id);
    return (await slots(db, r, day, quote.duration, 7)).filter(
      (s) => +s.starts_at !== +booking?.starts_at,
    );
  });
  const path = "/requests/:id/attachments";
  async function writable(tx, u, id) {
    const r = await request(tx, u, id, true);
    ensure(
      r.role === "client" &&
        r.status === "PENDING" &&
        +r.expires_at > Date.now(),
      403,
      "Anexos só podem ser alterados enquanto a solicitação está pendente.",
    );
  }
  route("get", path, async (u, id) => {
    await request(db, u, id);
    const rows =
      await db.$queryRaw`select id,object_path from rw_booking.service_attachments where request_id=${id}::uuid`;
    const urls = await files.urls(
      bucket,
      rows.map((a) => a.object_path),
    );
    return rows.map((a) => ({ id: a.id, url: urls[a.object_path] }));
  });
  route(
    "post",
    path,
    async (u, id, req) => {
      await db.$transaction((tx) => writable(tx, u, id));
      ensure(req.file, 400);
      const hash = createHash("sha256").update(req.file.buffer).digest("hex");
      ensure(
        (
          await db.$queryRaw`select 1 from rw_chat.approved_images where sha256=${hash}`
        ).length,
        403,
        "Use apenas imagens sintéticas previamente aprovadas.",
      );
      return files.save(bucket, id, req.file, async (tx, key, size) => {
        await writable(tx, u, id);
        const [count] =
          await tx.$queryRaw`select count(*)::int n from rw_booking.service_attachments where request_id=${id}::uuid`;
        ensure(count.n < 5, 409, "Limite de cinco fotos.");
        const [a] =
          await tx.$queryRaw`insert into rw_booking.service_attachments(request_id,uploaded_by,object_path,file_size) values(${id}::uuid,${u}::uuid,${key},${size}::int) returning id`;
        return a;
      });
    },
    rateLimit({
      windowMs: 60000,
      limit: 12,
      keyGenerator: (req) => req.userId,
    }),
    upload,
  );
  route("delete", path + "/:file", async (u, id, req) =>
    db.$transaction(async (tx) => {
      await writable(tx, u, id);
      const [a] =
        await tx.$queryRaw`delete from rw_booking.service_attachments where request_id=${id}::uuid and id=${z.uuid().parse(req.params.file)}::uuid returning object_path`;
      if (!a) unavailable();
      await files.reserve(tx, bucket, a.object_path);
      return { id };
    }),
  );
  router.use((err, req, res, next) => {
    if (err.professional)
      return res.status(err.status).json({ message: err.message });
    if (err instanceof z.ZodError || err.name === "MulterError")
      return res
        .status(400)
        .json({ message: "Confira os campos, valores e arquivos enviados." });
    if (
      ["23505", "23P01", "40001", "40P01", "23503"].includes(
        err.meta?.code ?? err.code,
      )
    )
      return res
        .status(409)
        .json({ message: "Conflito. Atualize os dados e tente novamente." });
    next(err);
  });
  return router;
}
