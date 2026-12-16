import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID as uuid } from "node:crypto";
import { database } from "./fixture.js";
import { media, optimize } from "./media.js";
import { professionalRoutes } from "./routes.js";
import { registration } from "../validation.js";
import express from "express";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import request from "supertest";
import sharp from "sharp";

test("Cadastro e edição restrita", () => {
  const data = {
    name: "Pessoa Sintética",
    role: "PROFESSIONAL",
    email: "a@example.invalid",
    phone: "81912345678",
    cpf: "52998224725",
    password: "teste-sintetico",
    terms: true,
  };
  assert.equal(registration.safeParse(data).success, false);
  assert.equal(
    registration.safeParse({ ...data, confirmPassword: "outra" }).success,
    false,
  );
  assert.equal(
    registration.parse({ ...data, confirmPassword: data.password })
      .confirmPassword,
    undefined,
  );
});
test("Profissionais, agenda, mídia e catálogo isolados", async (t) => {
  Object.assign(process.env, {
    NODE_ENV: "test",
    CHAT_MODE: "disabled",
    JWT_ACCESS_SECRET: uuid(),
    JWT_REFRESH_SECRET: uuid(),
    FRONTEND_URL: "http://localhost:5173",
  });
  const { pg, db } = await database();
  t.after(() => pg.close());
  const [a, b, c, id, other, category] = Array.from({ length: 6 }, () =>
    uuid(),
  );
  await db.$executeRaw`insert into users(id,name,role) values (${a},'Interno','PROFESSIONAL'),(${b},'Outro','PROFESSIONAL'),(${c},'Cliente','CLIENT')`;
  await db.$executeRaw`insert into professional_profiles(id,user_id) values(${id},${a}),(${other},${b})`;
  await db.$executeRaw`insert into service_categories(id,name) values(${category},'Pintura')`;
  await pg.exec("set role reworker_backend");
  const mediaFiles = new Map();
  const files = media(db, {
    storage: {
      from: () => ({
        upload: async (k, bytes) => {
          mediaFiles.set(k, bytes);
          return {};
        },
        createSignedUrls: async (paths, ttl) => {
          assert.equal(ttl, 600);
          return {
            data: paths.map((path) => ({
              path,
              signedUrl: "https://example.invalid/" + path,
            })),
          };
        },
        remove: async (paths) => {
          paths.forEach((k) => mediaFiles.delete(k));
          return {};
        },
      }),
    },
  });
  const app = express();
  app.use(
    express.json(),
    (req, res, next) => {
      req.userId = req.get("user");
      next();
    },
    professionalRoutes(db, files),
  );
  app.use((err, req, res, next) => {
    console.error(err.message);
    next(err);
  });
  const call = (user, path = "", method = "get", data) =>
    request(app)
      [method]("/professionals/me" + path)
      .set("user", user)
      .send(data);
  const { createApp } = await import("../app.js");
  const password = uuid();
  db.users = {
    findUnique: async () => ({
      id: a,
      is_active: true,
      password_hash: await bcrypt.hash(password, 4),
    }),
  };
  db.refresh_tokens = {
    create: async () => {},
    findFirst: async ({ where }) => ({ user_id: where.user_id }),
  };
  const api = createApp(db);
  const signUp = request.agent(api);
  const account = {
    role: "PROFESSIONAL",
    name: "Novo Teste",
    email: "novo@example.invalid",
    phone: "81912345678",
    cpf: "11144477735",
    password,
    confirmPassword: password,
    terms: true,
  };
  const transact = db.$transaction;
  db.$transaction = (fn) =>
    transact((tx) =>
      fn({
        ...tx,
        refresh_tokens: db.refresh_tokens,
        users: {
          create: async ({ data }) => {
            assert.ok(data.professional_profiles.create);
            assert.equal("confirmPassword" in data, false);
            const id = uuid();
            await tx.$executeRaw`insert into users(id,name,role) values(${id},${data.name},${data.role})`;
            await tx.$executeRaw`insert into professional_profiles(user_id) values(${id})`;
            return { id };
          },
        },
      }),
    );
  const register = (data) =>
    signUp
      .post("/api/v1/auth/register")
      .set("origin", process.env.FRONTEND_URL)
      .send(data);
  await register({ ...account, verification_status: "VERIFIED" }).expect(400);
  await register(account).expect(204);
  assert.equal(
    (await signUp.get("/api/v1/professionals/me").expect(200)).body
      .verification_status,
    "PENDING",
  );
  db.$transaction = transact;
  const agent = request.agent(api);
  await agent.get("/api/v1/professionals/me").expect(401);
  await agent
    .post("/api/v1/auth/login")
    .set("origin", process.env.FRONTEND_URL)
    .send({ identifier: "teste@example.invalid", password })
    .expect(204);
  await agent.get("/api/v1/professionals/me/dashboard").expect(200);
  const token = jwt.sign(
    { sub: c, sid: uuid() },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: 60 },
  );
  await request(api)
    .get("/api/v1/professionals/me")
    .set("Cookie", "rw_access=" + token)
    .expect(403);
  await call(c).expect(403);
  for (const bad of [
    { role: "PROFESSIONAL" },
    { verification_status: "VERIFIED" },
    { is_published: true },
    { experience_years: -1 },
  ])
    await call(a, "", "patch", bad).expect(400);
  await call(a, "/publish", "post").expect(409);
  await call(a, "", "patch", {
    display_name: "Ana Teste",
    bio: "Pintura de interiores",
    experience_years: 4,
    primary_category_id: category,
    hourly_rate: "20.00",
    onboarding_step: 3,
  }).expect(204);
  await call(a, "/status", "patch", { status: "BUSY" }).expect(204);
  const data = {
    category_id: category,
    description: "Pintura interna",
    pricing: "FIXED",
    base_price: "20.15",
    is_active: true,
  };
  for (const base_price of ["-1", "1.234", "x"])
    await call(a, "/services", "post", { ...data, base_price }).expect(400);
  const s = (await call(a, "/services", "post", data).expect(200)).body.id;
  await call(a, "/services", "post", data).expect(409);
  await call(b, "/services/" + s, "patch", { is_active: false }).expect(404);
  for (const is_active of [false, true])
    await call(a, "/services/" + s, "patch", { is_active }).expect(204);
  const slot = { weekday: 1, start: "08:00", end: "12:00" };
  await call(a, "/availability", "put", [slot, slot]).expect(400);
  await call(a, "/availability", "put", [{ ...slot, start: "15:00" }]).expect(
    400,
  );
  await Promise.all(
    [1, 2].map(() => call(a, "/availability", "put", [slot]).expect(204)),
  );
  await assert.rejects(
    db.$executeRaw`insert into professional_availability(professional_id,weekday,start_time,end_time)values(${id},1,'10:00','15:00')`,
    (e) => e.code === "23P01",
  );
  const exception = {
    day: "2027-02-03",
    type: "UNAVAILABLE",
    start: "00:00",
    end: "24:00",
    reason: "Folga",
  };
  const ex = "/availability/exceptions";
  const key = (await call(a, ex, "post", exception).expect(200)).body.id;
  await call(a, ex, "post", exception).expect(409);
  await call(a, ex + "/" + key, "patch", { ...exception, end: "15:00" }).expect(
    204,
  );
  assert.equal((await call(a, "/calendar")).body.exceptions.length, 1);
  await call(b, ex + "/" + key, "delete").expect(404);
  await call(a, ex + "/" + key, "delete").expect(204);
  db.professional_profiles = { findFirst: async () => ({ id }) };
  const areaUrl = "/api/v1/professionals/me/service-areas";
  const point = {
    latitude: -8.012,
    longitude: -35.111,
    radiusKm: 10,
    city: "Recife",
    state: "PE",
  };
  await agent
    .post(areaUrl)
    .set("origin", process.env.FRONTEND_URL)
    .send({ ...point, radiusKm: 90 })
    .expect(400);
  const area = (
    await agent
      .post(areaUrl)
      .set("origin", process.env.FRONTEND_URL)
      .send(point)
      .expect(201)
  ).body;
  await agent
    .patch(areaUrl + "/" + area.id)
    .set("origin", process.env.FRONTEND_URL)
    .send({ radiusKm: 5 })
    .expect(200);
  const bytes = await sharp({
    create: { width: 12, height: 10, channels: 3, background: "blue" },
  })
    .withMetadata()
    .png()
    .toBuffer();
  const add = (file) =>
    request(app)
      .post("/professionals/me/portfolio")
      .set("user", a)
      .field("title", "Parede")
      .attach("image", file, "foto.png");
  await add(Buffer.from("inválida")).expect(400);
  await add(Buffer.alloc(5242881)).expect(400);
  const work = (await add(bytes).expect(200)).body.id;
  const work2 = (await add(bytes).expect(200)).body.id;
  await call(a, "/portfolio/order", "patch", { ids: [work2, work] }).expect(
    204,
  );
  await call(a, "/portfolio/" + work, "patch", { title: "Atualizado" }).expect(
    204,
  );
  await call(b, "/portfolio/" + work, "delete").expect(404);
  assert.equal((await call(a, "/portfolio")).body[0].id, work2);
  await call(a, "/portfolio/" + work, "delete").expect(204);
  await pg.exec(
    "reset role;update rw_pro.media_cleanup set due=now()-interval '1 day';set role reworker_backend",
  );
  await files.clean();
  assert.equal(mediaFiles.size, 1);
  const avatar = await optimize({ buffer: bytes, mimetype: "image/png" }, true);
  assert.equal((await sharp(avatar).metadata()).exif, undefined);
  await request(app)
    .patch("/me/avatar")
    .set("user", a)
    .attach("image", bytes, "foto.png")
    .expect(204);
  assert.equal((await call(a, "/completeness")).body.percent, 100);
  await call(a, "/publish", "post").expect(204);
  assert.equal((await call(a)).body.progress.state, "Aguardando análise");
  const list = () =>
    request(app).get("/professionals?q=Ana&city=Recife&minPrice=20&sort=price");
  assert.equal((await list()).body.length, 0);
  await assert.rejects(
    db.$executeRaw`update professional_profiles set verification_status='VERIFIED' where id=${id}`,
  );
  await pg.exec("reset role");
  await pg.exec("set role reworker_reviewer")
  await assert.rejects(db.$queryRaw`select rw_pro.review(${id}::uuid,'approve','Sem verificação')`)
  await pg.exec("set role reworker_backend")
  await assert.rejects(db.$queryRaw`select rw_pro.review(${id}::uuid,'approve','Acesso sem permissão')`)
  await pg.exec("reset role")
  await db.$executeRaw`update professional_profiles set verification_status='VERIFIED',safety_approved_at=now() where id=${id}`
  await pg.exec("set role reworker_reviewer")
  await db.$queryRaw`select rw_pro.review(${id}::uuid,'approve','Perfil conferido')`
  await pg.exec("reset role")
  assert.equal((await db.$queryRaw`select * from rw_pro.review_events`).length,1)
  await pg.exec("set role reworker_backend");
  const result = (await list().expect(200)).body;
  assert.equal(result[0].professional_services[0].base_price, "20.15");
  const detail = (
    await request(app)
      .get("/professionals/" + id)
      .expect(200)
  ).body;
  assert.equal(detail.portfolio.length, 1);
  assert.doesNotMatch(
    JSON.stringify(detail),
    /Interno|latitude|longitude|object_path|password|phone|cpf|email/,
  );
  await call(a, "/unpublish", "post").expect(204);
  await pg.exec("reset role; set role reworker_reviewer")
  await db.$queryRaw`select rw_pro.review(${id}::uuid,'suspend','Revisão necessária')`
  await pg.exec("reset role; set role reworker_backend")
  assert.equal((await call(a)).body.progress.state,"Suspenso")
  await call(a,"/publish","post").expect(409)
  await request(app)
    .get("/professionals/" + id)
    .expect(404);
  await call(a, "/services/" + s, "delete").expect(204);
  await agent
    .delete(areaUrl + "/" + area.id)
    .set("origin", process.env.FRONTEND_URL)
    .expect(204);
  await request(app).delete("/me/avatar").set("user", a).expect(204);
});
