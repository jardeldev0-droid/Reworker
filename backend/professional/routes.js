import { protectCalendar } from "../bookings/availability.js";
import { summary } from "../bookings/repository.js";
import { enabled } from "../bookings/stateMachine.js";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import * as v from "./validation.js";
import * as repo from "./repository.js";
import { media, portfolio, maxWorks, upload } from "./media.js";
const one = (rows) => rows[0] ?? v.fail();
async function lock(tx, id) {
  one(
    await tx.$queryRaw`select id from professional_profiles where id=${id}::uuid for update`,
  );
}
async function category(tx, id) {
  if (
    id &&
    !(
      await tx.$queryRaw`select id from service_categories where id=${id}::uuid and is_active`
    ).length
  )
    v.fail(400, "Categoria indisponível.");
}
export function professionalRoutes(db, files = media(db)) {
  const r = Router();
  const me = "/professionals/me";
  r.use(
    ["/professionals", "/me/avatar"],
    rateLimit({
      windowMs: 60000,
      limit: 150,
      keyGenerator: (req) => req.userId,
      message: { message: "Aguarde antes de tentar novamente." },
    }),
  );
  const fileLimit = rateLimit({
    windowMs: 60000,
    limit: 12,
    keyGenerator: (req) => req.userId,
    message: { message: "Limite de imagens atingido." },
  });
  r.patch("/me/avatar", fileLimit, upload, async (req, res) => {
    let file = req.file;
    if (
      !file &&
      typeof req.body?.avatar_url === "string" &&
      req.body.avatar_url.startsWith("data:image/jpeg;base64,")
    )
      file = {
        buffer: Buffer.from(req.body.avatar_url.slice(23), "base64"),
        mimetype: "image/jpeg",
      };
    await files.avatar(req.userId, file);
    res.sendStatus(204);
  });
  r.delete("/me/avatar", async (req, res) => {
    await files.avatar(req.userId, null, true);
    res.sendStatus(204);
  });
  r.use(me, async (req, res, next) => {
    const [row] =
      await db.$queryRaw`select p.id from professional_profiles p join users u on u.id=p.user_id where u.id=${req.userId}::uuid and u.role='PROFESSIONAL' and u.is_active`;
    if (!row) v.fail(403, "Acesso exclusivo para profissionais.");
    req.owner = row.id;
    next();
  });
  function handler(fn) {
    return async (req, res) => {
      const result = await fn(
        req.owner,
        req.body,
        req.params.id ? v.uuid.parse(req.params.id) : null,
        req,
      );
      if (result === undefined) res.sendStatus(204);
      else res.json(result);
    };
  }
  const write = (fn) =>
    handler((id, b, key, req) =>
      db.$transaction(async (tx) => {
        await lock(tx, id);
        const result = await fn(tx, id, b, key, req);
        if (enabled() && req.path.includes("/availability"))
          await protectCalendar(tx, id);
        return result;
      }),
    );
  r.get(
    [me, me + "/dashboard"],
    handler(async (id, b, k, req) => ({
      ...(await repo.dashboard(db, id, files)),
      ...(await repo.statistics(db, req.userId)),
    })),
  );
  r.get(
    me + "/statistics",
    handler((id, b, k, req) => repo.statistics(db, req.userId, req.query.days)),
  );
  r.get(
    me + "/completeness",
    handler(async (id) => (await repo.dashboard(db, id)).progress),
  );
  r.patch(
    me,
    write(async (tx, id, b) => {
      const data = v.profile.parse(b);
      await category(tx, data.primary_category_id);
      const [p] =
        await tx.$queryRaw`select display_name,bio,experience_years,hourly_rate::text,primary_category_id,onboarding_step from professional_profiles where id=${id}::uuid`;
      const d = { ...p, ...data };
      await tx.$executeRaw`update professional_profiles set display_name=${d.display_name},bio=${d.bio},experience_years=${d.experience_years}::int,hourly_rate=${d.hourly_rate}::numeric,primary_category_id=${d.primary_category_id}::uuid,onboarding_step=${d.onboarding_step}::int where id=${id}::uuid`;
    }),
  );
  r.patch(
    me + "/status",
    write(async (tx, id, b) => {
      await tx.$executeRaw`update professional_profiles set availability_status=${v.status.parse(b).status} where id=${id}::uuid`;
    }),
  );
  r.post(
    me + "/publish",
    write(async (tx, id) => {
      const p = await repo.dashboard(tx, id);
      if (p.suspended_at || !p.progress.ready || p.verification_status === "REJECTED")
        v.fail(409, "Complete o perfil e confira a verificação.");
      if (p.is_published && p.eligible) return;
      await tx.$executeRaw`update professional_profiles set review_requested_at=coalesce(review_requested_at,now()),disabled_at=null,is_published=false where id=${id}::uuid`;
    }),
  );
  r.post(
    me + "/unpublish",
    write(async (tx, id) => {
      await tx.$executeRaw`update professional_profiles set review_requested_at=null,disabled_at=now(),is_published=false where id=${id}::uuid`;
    }),
  );
  const service = me + "/services";
  r.get(
    service,
    handler((id) => repo.services(db, id)),
  );
  r.post(
    service,
    write(async (tx, id, b) => {
      const d = v.service(b);
      await category(tx, d.category_id);
      return one(
        await tx.$queryRaw`insert into professional_services(professional_id,category_id,description,pricing,base_price,is_active) values(${id}::uuid,${d.category_id}::uuid,${d.description},${d.pricing},${d.base_price}::numeric,${d.is_active}) returning id`,
      );
    }),
  );
  r.patch(
    service + "/:id",
    write(async (tx, id, b, k) => {
      const old = one(
        await tx.$queryRaw`select category_id,description,pricing,base_price::text,is_active from professional_services where professional_id=${id}::uuid and id=${k}::uuid`,
      );
      const d = v.service({ ...old, ...b });
      await category(tx, d.category_id);
      await tx.$executeRaw`update professional_services set category_id=${d.category_id}::uuid,description=${d.description},pricing=${d.pricing},base_price=${d.base_price}::numeric,is_active=${d.is_active} where id=${k}::uuid and professional_id=${id}::uuid`;
    }),
  );
  r.delete(
    service + "/:id",
    write(async (tx, id, b, k) => {
      one(
        await tx.$queryRaw`delete from professional_services where professional_id=${id}::uuid and id=${k}::uuid returning id`,
      );
    }),
  );
  const works = me + "/portfolio";
  r.get(
    works,
    handler((id) => repo.gallery(db, id, files)),
  );
  r.post(
    works,
    fileLimit,
    upload,
    handler(async (id, b, k, req) => {
      const d = v.artwork.parse(b);
      return files.save(portfolio, id, req.file, async (tx, path) => {
        await lock(tx, id);
        const [row] =
          await tx.$queryRaw`select count(*)::int total,coalesce(max(sort_order),-1)+1 pos from professional_portfolios where professional_id=${id}::uuid`;
        if (row.total >= maxWorks) v.fail(409, "Limite de trabalhos atingido.");
        return one(
          await tx.$queryRaw`insert into professional_portfolios(professional_id,title,description,object_path,sort_order) values(${id}::uuid,${d.title},${d.description},${path},${row.pos}::int) returning id`,
        );
      });
    }),
  );
  r.patch(
    works + "/order",
    write(async (tx, id, b) => {
      const ids = z.array(v.uuid).max(maxWorks).parse(b?.ids);
      const [{ total }] =
        await tx.$queryRaw`select count(*)::int total from professional_portfolios where professional_id=${id}::uuid`;
      if (ids.length !== total || new Set(ids).size !== total)
        v.fail(409, "Atualize a galeria.");
      const n =
        await tx.$executeRaw`update professional_portfolios p set sort_order=x.pos-1 from jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb) with ordinality x(key,pos) where p.professional_id=${id}::uuid and p.id=x.key::uuid`;
      if (n !== total) v.fail();
    }),
  );
  r.patch(
    works + "/:id",
    write(async (tx, id, b, k) => {
      const d = v.artwork.parse(b);
      one(
        await tx.$queryRaw`update professional_portfolios set title=${d.title},description=${d.description} where professional_id=${id}::uuid and id=${k}::uuid returning id`,
      );
    }),
  );
  r.delete(
    works + "/:id",
    write(async (tx, id, b, k) => {
      const row = one(
        await tx.$queryRaw`delete from professional_portfolios where professional_id=${id}::uuid and id=${k}::uuid returning object_path`,
      );
      await files.reserve(tx, portfolio, row.object_path);
    }),
  );
  const av = me + "/availability",
    ex = av + "/exceptions";
  r.get(
    av,
    handler((id) => repo.weekly(db, id)),
  );
  r.put(
    av,
    write(async (tx, id, b) => {
      const data = v.week.parse(b);
      await tx.$executeRaw`delete from professional_availability where professional_id=${id}::uuid`;
      await tx.$executeRaw`insert into professional_availability(professional_id,weekday,start_time,end_time) select ${id}::uuid,(x->>'weekday')::smallint,(x->>'start')::time,(x->>'end')::time from jsonb_array_elements(${JSON.stringify(data)}::jsonb) x`;
    }),
  );
  r.get(
    ex,
    handler((id) => repo.exceptions(db, id)),
  );
  r.post(
    ex,
    write(async (tx, id, b) => {
      const d = v.exception.parse(b);
      return one(
        await tx.$queryRaw`insert into professional_availability_exceptions(professional_id,day,start_time,end_time,type,reason) values(${id}::uuid,${d.day}::date,${d.start}::time,${d.end}::time,${d.type},${d.reason}) returning id`,
      );
    }),
  );
  r.patch(
    ex + "/:id",
    write(async (tx, id, b, k) => {
      const d = v.exception.parse(b);
      one(
        await tx.$queryRaw`update professional_availability_exceptions set day=${d.day}::date,start_time=${d.start}::time,end_time=${d.end}::time,type=${d.type},reason=${d.reason} where professional_id=${id}::uuid and id=${k}::uuid returning id`,
      );
    }),
  );
  r.delete(
    ex + "/:id",
    write(async (tx, id, b, k) => {
      one(
        await tx.$queryRaw`delete from professional_availability_exceptions where professional_id=${id}::uuid and id=${k}::uuid returning id`,
      );
    }),
  );
  r.get(
    me + "/calendar",
    handler(async (id, b, key, req) => ({
      week: await repo.weekly(db, id),
      exceptions: await repo.exceptions(db, id),
      timeZone: "America/Recife",
      ...(await summary(db, req.userId)),
    })),
  );
  r.get(
    "/professionals",
    handler((id, b, k, req) =>
      repo.catalog(db, files, v.page.parse(req.query)),
    ),
  );
  r.get(
    [
      "/professionals/:id",
      "/professionals/:id/services",
      "/professionals/:id/portfolio",
    ],
    handler(async (owner, b, id, req) => {
      const row = one(await repo.catalog(db, files, v.page.parse({}), id));
      if (req.path.endsWith("/services")) return row.professional_services;
      const works = await repo.gallery(db, id, files);
      if (req.path.endsWith("/portfolio")) return works;
      return { ...row, portfolio: works, week: await repo.weekly(db, id) };
    }),
  );
  r.use((err, req, res, next) => {
    if (err.professional)
      return res.status(err.status).json({ message: err.message });
    if (err instanceof z.ZodError || err.name === "MulterError")
      return res.status(400).json({
        message: "Confira os dados, o formato e os intervalos informados.",
      });
    const code = err.meta?.code ?? err.code;
    if (["23505", "23P01", "23503"].includes(code))
      return res.status(409).json({
        message:
          code === "23P01"
            ? "Os horários se sobrepõem."
            : "Cadastro duplicado ou vinculado a outro registro.",
      });
    next(err);
  });
  return r;
}
