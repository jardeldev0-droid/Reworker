import test from "node:test";
import assert from "node:assert/strict";
import { Client } from "pg";
import { testBrowser } from "./browser.js";
import { media } from "../professional/media.js";
import sharp from "sharp";
import { createHash } from "node:crypto";
import { randomUUID as uid } from "node:crypto";
import { readFileSync } from "node:fs";
import express from "express";
import request from "supertest";
import { PrismaClient } from "@prisma/client";
import { baseSchema, database as fixture } from "../professional/fixture.js";
import { professionalRoutes } from "../professional/routes.js";
import { bookingRoutes } from "./routes.js";
import { transition, dayOf } from "./stateMachine.js";
import { expireDue } from "./service.js";
import { processOne } from "../chat/events.js";
test("PGlite aplica o esquema privado e preserva vínculos antigos", async (t) => {
  const { pg } = await fixture();
  t.after(() => pg.close());
  await pg.exec(
    "create schema realtime;create function realtime.send(jsonb,text,text,boolean) returns void language sql as 'select null::void';create table user_preferences(user_id uuid primary key);create table addresses(id uuid primary key,user_id uuid)",
  );
  const apply = async (file) =>
    pg.exec(
      "begin;" +
        readFileSync(
          new URL(
            "../../supabase/migrations/" + file + ".sql",
            import.meta.url,
          ),
          "utf8",
        ) +
        ";commit;",
    );
  await apply("20261215195719_rw_chat");
  await pg.exec(
    "insert into users(id,name) values(gen_random_uuid(),'A'),(gen_random_uuid(),'B');insert into rw_chat.synthetic_users select id from users;insert into rw_chat.request_links select gen_random_uuid(),a.id,b.id,'Teste' from users a,users b where a.id<b.id",
  );
  await apply("20261216003746_service_bookings");
  assert.equal(
    (await pg.query("select * from rw_chat.request_links")).rows.length,
    1,
  );
  await pg.exec("set role authenticated");
  await assert.rejects(pg.query("select * from rw_booking.service_requests"));
});
test("Ações específicas por participante e estado", () => {
  assert.throws(() => transition("PENDING", "client", "accept"));
  assert.throws(() => transition("CANCELLED", "professional", "start"));
  assert.throws(() => transition("IN_PROGRESS", "client", "cancel"));
  assert.equal(
    transition("AWAITING_CONFIRMATION", "client", "confirm-completion").next,
    "COMPLETED",
  );
});
test(
  "PostgreSQL descartável, PostGIS, GiST e API",
  { skip: process.env.RW_TEST_CLUSTER !== "isolated" },
  async (t) => {
    const opts = {
      host: "127.0.0.1",
      port: 55705,
      user: "postgres",
      database: "postgres",
      password: process.env.PGPASSWORD,
    };
    const admin = new Client(opts);
    await admin.connect();
    const database = "rw_test_" + uid().replaceAll("-", "");
    const password = uid();
    await admin.query("create database " + database);
    const sql = new Client({ ...opts, database });
    await sql.connect();
    let db, other;
    t.after(async () => {
      await db?.$disconnect();
      await other?.$disconnect();
      await sql.end();
      await admin.query("drop database " + database);
      await admin.query("drop role if exists " + database);
      await admin.end();
    });
    const migration = (name) =>
      readFileSync(
        new URL("../../supabase/migrations/" + name + ".sql", import.meta.url),
        "utf8",
      );
    const existing = await sql.query(
      "select rolname from pg_roles where rolname in ('anon','authenticated','reworker_backend')",
    );
    const base =
      existing.rows.length === 3
        ? baseSchema.replace(/create role \w+;/g, "")
        : baseSchema;
    await sql.query(base);
    await sql.query(`create role ${database} in role reworker_backend login password '${password}';
 create schema gis;create extension postgis schema gis;grant usage on schema gis to reworker_backend;
 create schema realtime;create function realtime.send(jsonb,text,text,boolean) returns void language sql as 'select null::void';
 create table user_preferences(user_id uuid primary key);
 create table addresses(id uuid primary key,user_id uuid,street text,number text,complement text,neighborhood text,city text,state text,zip_code text,location gis.geography);
 grant select on addresses,user_preferences to reworker_backend;
 alter table professional_service_areas add column center_location gis.geography;`);
    for (const name of [
      "20261215195719_rw_chat",
      "20261215202125_professional_workspace",
      "20261216003746_service_bookings",
    ])
      await sql.query("begin;" + migration(name) + ";commit;");
    const [client, pro, third, profile, category, service, address] =
      Array.from({ length: 7 }, uid);
    await sql.query(`insert into users(id,name,role) values('${client}','Teste Cliente','CLIENT'),('${pro}','Teste Profissional','PROFESSIONAL'),('${third}','Terceiro','CLIENT');
 insert into rw_chat.synthetic_users select id from users;
 insert into service_categories(id,name) values('${category}','Pintura');
 insert into professional_profiles(id,user_id,primary_category_id,display_name,bio,experience_years,verification_status,is_published,safety_approved_at) values('${profile}','${pro}','${category}','Pintor','Sintético',4,'VERIFIED',true,now());
 insert into professional_services(id,professional_id,category_id,description,pricing) values('${service}','${profile}','${category}','Pintura interna','QUOTE');
 insert into professional_availability(professional_id,weekday,start_time,end_time) select '${profile}',i,'08:00','18:00' from generate_series(0,6)i;
 insert into professional_service_areas(professional_id,radius_km,center_location) values('${profile}',10,'POINT(-34 -8)');
 insert into addresses(id,user_id,street,number,city,state,location) values('${address}','${client}','Via fictícia','1','Teste','PE','POINT(-34 -8)');`);
    const connect = () =>
      new PrismaClient({
        datasourceUrl: `postgresql://${database}:${password}@127.0.0.1:55705/${database}?connection_limit=1`,
      });
    db = connect();
    other = connect();
    process.env.CHAT_MODE = "synthetic";
    const stored = new Map();
    const storage = {
      storage: {
        from: () => ({
          upload: async (key, bytes) => {
            stored.set(key, bytes);
            return {};
          },
          createSignedUrls: async (paths) => ({
            data: paths.map((path) => ({
              path,
              signedUrl: "https://example.invalid/" + path,
            })),
          }),
        }),
      },
    };
    function agent(user, conn = db) {
      const app = express()
        .use(express.json())
        .use((req, res, next) => {
          req.userId = user;
          next();
        })
        .use(bookingRoutes(conn, media(conn, storage)))
        .use(professionalRoutes(conn))
        .use((e, req, res, next) => {
          if (res.headersSent) return next(e);
          console.error(e.message);
          res.sendStatus(500);
        });
      return request(app);
    }
    const c = agent(client),
      p = agent(pro),
      stranger = agent(third);
    process.env.BOOKINGS_MODE = "disabled";
    await c.get("/requests").expect(403);
    process.env.BOOKINGS_MODE = "synthetic";
    assert.equal(
      (await p.get("/professionals/me/statistics?days=1")).body.totals
        .acceptance,
      null,
    );
    const day = dayOf(Date.now() + 3 * 86400000);
    const body = {
      profileId: profile,
      serviceId: service,
      addressId: address,
      title: "Teste de serviço",
      description: "Descrição sintética",
      day,
      key: uid(),
    };
    await stranger.post("/requests").send(body).expect(422);
    await c.get("/requests/options").expect(200);
    const post = async (a, path, b = {}) =>
      (await a.post(path).send(b).expect(200)).body;
    const create = async (key = uid()) =>
      "/requests/" + (await post(c, "/requests", { ...body, key })).id;
    await sql.query("update professional_services set is_active=false");
    await c.post("/requests").send(body).expect(404);
    await sql.query(
      "update professional_services set is_active=true; update professional_profiles set is_published=false",
    );
    await c.post("/requests").send(body).expect(404);
    await sql.query("update professional_profiles set is_published=true");
    const path = await create(body.key);
    await c
      .post(path + "/accept")
      .send({ status: "COMPLETED" })
      .expect(400);
    await stranger.get(path + "/attachments").expect(404);
    await c
      .post(path + "/attachments")
      .attach("image", Buffer.from("invalid"), "bad.png")
      .expect(403);
    await c.get("/requests").query({ q: "' or 1=1--" }).expect(200);
    await c
      .post("/requests")
      .send({ ...body, title: "Outro serviço" })
      .expect(409);
    assert.equal(await create(body.key), path);
    await stranger.get(path).expect(404);
    await c
      .post(path + "/accept")
      .send({})
      .expect(403);
    assert.equal((await p.get(path).expect(200)).body.address, undefined);
    const quote = {
      labor: "10.15",
      materials: "0.20",
      extra: "1",
      description: "Pintar parede",
      duration: 120,
      validUntil: new Date(Date.now() + 86400000).toISOString(),
      previous: null,
    };
    async function prepare(path) {
      await post(p, path + "/accept");
      await p
        .post(path + "/quotes")
        .send({ ...quote, labor: "-1" })
        .expect(400);
      await post(p, path + "/quotes", quote);
      const [v1] = (await c.get(path + "/quotes").expect(200)).body;
      assert.equal(v1.total, "11.35");
      await post(p, path + "/quotes", { ...quote, previous: v1.id });
      await c
        .post("/quotes/" + v1.id + "/accept")
        .send({})
        .expect(409);
      const [v2] = (await c.get(path + "/quotes")).body;
      await post(c, "/quotes/" + v2.id + "/accept");
      await c
        .post("/quotes/" + v2.id + "/accept")
        .send({})
        .expect(409);
    }
    const image = await sharp({
      create: { width: 16, height: 16, channels: 3, background: "blue" },
    })
      .withMetadata()
      .png()
      .toBuffer();
    await sql.query("insert into rw_chat.approved_images values($1)", [
      createHash("sha256").update(image).digest("hex"),
    ]);
    const file = (
      await c
        .post(path + "/attachments")
        .attach("image", image, "fixture.png")
        .expect(200)
    ).body;
    assert.equal(
      (await sharp([...stored.values()][0]).metadata()).exif,
      undefined,
    );
    assert.equal((await p.get(path + "/attachments")).body[0].id, file.id);
    await stranger.delete(path + "/attachments/" + file.id).expect(404);
    await c.delete(path + "/attachments/" + file.id).expect(200);
    await prepare(path);
    const second = await create();
    await prepare(second);
    const slots =
      "/professionals/" +
      profile +
      "/available-slots?requestId=" +
      path.split("/")[2] +
      "&day=" +
      day;
    const available = (await c.get(slots).expect(200)).body;
    const start = (i) => ({ startsAt: available[i].starts_at });
    const race = await Promise.all([
      c.post(path + "/booking").send(start(0)),
      agent(client, other)
        .post(second + "/booking")
        .send(start(0)),
    ]);
    assert.deepEqual(race.map((x) => x.status).sort(), [200, 409]);
    const [won, lost] =
      race[0].status === 200 ? [path, second] : [second, path];
    await c
      .post(lost + "/booking")
      .send(start(1))
      .expect(409);
    await post(c, lost + "/booking", start(8));
    await p.put("/professionals/me/availability").send([]).expect(409);
    const exceptions = "/professionals/me/availability/exceptions";
    await p
      .post(exceptions)
      .send({ day, type: "UNAVAILABLE", start: "09:00", end: "10:00" })
      .expect(409);
    await post(p, exceptions, {
      day,
      type: "UNAVAILABLE",
      start: "16:00",
      end: "17:00",
    });
    await post(p, exceptions, {
      day,
      type: "EXTRA_AVAILABILITY",
      start: "19:00",
      end: "21:00",
    });
    const after = (await c.get(slots)).body;
    assert.ok(!after.some((s) => s.starts_at === start(28).startsAt));
    assert.ok(
      after.some(
        (s) => s.starts_at === new Date(day + "T19:00:00-03:00").toISOString(),
      ),
    );
    const booking = (await c.get(won)).body.booking;
    const change = "/bookings/" + booking.id + "/reschedule";
    await post(c, change, start(16));
    const proposal = (await p.get(won)).body.proposal.id;
    await c
      .post(change + "/accept")
      .send({ proposal })
      .expect(409);
    await post(p, change + "/reject", { proposal });
    await post(c, change, start(16));
    const nextProposal = (await p.get(won)).body.proposal.id;
    const collision = await create();
    await prepare(collision);
    await post(c, collision + "/booking", start(16));
    await p
      .post(change + "/accept")
      .send({ proposal: nextProposal })
      .expect(409);
    assert.equal((await c.get(won)).body.booking.id, booking.id);
    await post(c, collision + "/cancel", { reason: "Mudança de planos" });
    await post(p, change + "/accept", { proposal: nextProposal });
    await p
      .post(won + "/start")
      .send({})
      .expect(409);
    await post(c, lost + "/cancel", { reason: "Mudança de planos" });
    await sql.query(
      `update rw_booking.service_bookings set starts_at=now()-interval '1 minute',ends_at=now()+interval '119 minutes' where status='CONFIRMED'`,
    );
    await post(p, won + "/start");
    await post(p, won + "/request-completion");
    await post(c, won + "/confirm-completion");
    const rejected = await create();
    await post(p, rejected + "/reject", { reason: "Sem disponibilidade" });
    await p
      .post(rejected + "/accept")
      .send({})
      .expect(409);
    const revised = await create();
    await post(p, revised + "/accept");
    await post(p, revised + "/quotes", quote);
    const first = (await c.get(revised + "/quotes")).body[0];
    await post(c, "/quotes/" + first.id + "/reject");
    await post(p, revised + "/quotes", { ...quote, previous: first.id });
    await sql.query(
      "update rw_booking.service_quotes set valid_until=now() where status='PENDING'",
    );
    await expireDue(db);
    assert.equal((await c.get(revised)).body.status, "ACCEPTED");
    const pending = await create();
    await sql.query(
      "update rw_booking.service_requests set expires_at=now() where status='PENDING'",
    );
    await expireDue(db);
    assert.equal((await c.get(pending)).body.status, "EXPIRED");
    assert.equal(
      (await p.get("/professionals/me/statistics?days=7").expect(200)).body
        .totals.completion,
      33.3,
    );
    await c.get("/requests").expect(200);
    assert.equal(
      (await c.get("/requests?view=recent").expect(200)).body.overview.pending,
      0,
    );
    await c.get("/requests/options").expect(200);
    await stranger.get(revised + "/history").expect(404);
    await stranger.get("/quotes/" + first.id).expect(404);
    assert.equal((await stranger.get("/requests")).body.rows.length, 0);
    assert.equal(
      (
        await sql.query(
          "select * from rw_chat.notification_outbox where event_type='BOOKING_REMINDER' and processed_at is null",
        )
      ).rowCount,
      0,
    );
    const stats = await p
      .get("/professionals/me/statistics?days=90")
      .expect(200);
    assert.equal(stats.body.totals.acceptance, 80);
    assert.equal(stats.body.totals.approval, 75);
    await p.get("/professionals/me/statistics?days=4").expect(400);
    await stranger.get("/professionals/me/statistics").expect(403);
    assert.equal(
      (await c.get("/requests?view=history&status=CANCELLED")).body.rows.length,
      2,
    );
    await c.get("/bookings/" + booking.id).expect(200);
    await stranger.get("/bookings/" + booking.id).expect(404);
    const summary = await sql.query(
      "select count(*)::int n,count(distinct client_message_id)::int unique_count from rw_chat.messages where type='SYSTEM'",
    );
    const events = await sql.query(
      "select count(*)::int n from rw_booking.service_status_history",
    );
    assert.equal(summary.rows[0].unique_count, events.rows[0].n);
    assert.equal(summary.rows[0].n, events.rows[0].n);
    assert.equal(
      (
        await sql.query(
          "select 1 from rw_chat.conversation_participants where user_id=$1",
          [third],
        )
      ).rowCount,
      0,
    );
    if (process.env.RW_BROWSER === "1")
      await testBrowser({ db, client, pro, profile, service, day });
    assert.ok(await processOne(db, async () => {}));
    await assert.rejects(
      db.$executeRaw`delete from rw_booking.service_status_history`,
    );
    assert.equal(
      (
        await sql.query(
          "select has_schema_privilege('anon','rw_booking','usage') as permitted",
        )
      ).rows[0].permitted,
      false,
    );
  },
);
