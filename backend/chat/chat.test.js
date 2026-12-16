import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID as uid } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import request from "supertest";
import express from "express";
import jwt from "jsonwebtoken";
import sharp from "sharp";
import { chatRoutes } from "./routes.js";
import { configure, cleanup, sanitize } from "./storage.js";
import { session, startChat } from "./realtime.js";
import { WebSocket } from "ws";
import { once } from "node:events";
import { processOne, serviceEvent } from "./events.js";
function adapter(pg) {
  const query = (strings, ...values) =>
    pg.query(
      strings.reduce((a, b, i) => a + "$" + i + b),
      values,
    );
  return {
    $queryRaw: async (...args) => (await query(...args)).rows,
    $executeRaw: async (...args) => (await query(...args)).affectedRows,
    $transaction: (fn) => pg.transaction((tx) => fn(adapter(tx))),
  };
}
test("Imagens", async () => {
  const buffer = await sharp({
    create: { width: 8, height: 8, channels: 3, background: "blue" },
  })
    .withMetadata()
    .png()
    .toBuffer();
  assert.equal(
    (await sharp(await sanitize({ buffer, mimetype: "image/png" })).metadata())
      .exif,
    undefined,
  );
  for (const bad of [Buffer.from("<script>"), Buffer.alloc(5242881)])
    await assert.rejects(sanitize({ buffer: bad, mimetype: "image/png" }));
  await assert.rejects(sanitize({ buffer, mimetype: "image/jpeg" }));
});
test("Postgres isolado e API", { timeout: 20000 }, async (t) => {
  Object.assign(process.env, {
    JWT_REFRESH_SECRET: uid(),
    CHAT_MODE: "synthetic",
    NODE_ENV: "test",
    REALTIME_ENABLED: "false",
    FRONTEND_URL: "http://localhost:5173",
    JWT_ACCESS_SECRET: uid(),
  });
  const pg = await PGlite.create();
  t.after(() => pg.close());
  await pg.exec(
    "create role anon;create role authenticated;create role reworker_backend;create schema realtime;create function realtime.send(jsonb,text,text,boolean) returns void language sql as 'select null::void';create table users(id uuid primary key,name text,avatar_url text);create table user_preferences(user_id uuid primary key);",
  );
  await pg.exec(
    "begin;" +
      readFileSync(
        new URL(
          "../../supabase/migrations/20261215195719_rw_chat.sql",
          import.meta.url,
        ),
        "utf8",
      ) +
      "commit;",
  );
  const db = adapter(pg);
  const [a, b, x, r] = [uid(), uid(), uid(), uid()];
  for (const id of [a, b, x]) {
    await db.$executeRaw`insert into users(id,name) values(${id},'Exemplo')`;
    await db.$executeRaw`insert into rw_chat.synthetic_users values(${id})`;
  }
  await db.$executeRaw`insert into rw_chat.request_links values(${r},${a},${b},'Pintura')`;
  await pg.exec(
    "grant select on public.users to reworker_backend;grant select,insert,update on public.user_preferences to reworker_backend;set role reworker_backend;",
  );
  const app = express();
  app.use(
    express.json(),
    (req, res, next) => {
      req.userId = req.get("user");
      next();
    },
    chatRoutes(db),
  );
  app.use((err, req, res, next) => {
    console.error(err.message);
    next(err);
  });
  const api = (u, path, body, method = body ? "post" : "get") =>
    request(app)
      [method]("/" + path)
      .set("user", u)
      .send(body);
  const create = "requests/" + r + "/conversation";
  const { id } = (await api(a, create, {}).expect(200)).body;
  assert.equal((await api(b, create, {})).body.id, id);
  await api(x, create, {}).expect(404);
  const c = "conversations/" + id,
    m = c + "/messages";
  await api(x, c).expect(404);
  await api(x, m).expect(404);
  await api(a, c + "/archive", {}).expect(204);
  assert.ok((await api(a, "conversations")).body[0].archived_at);
  assert.equal((await api(b, c)).body.archived_at, null);
  const send = { clientId: uid(), content: "<script> ' OR 1=1" };
  for (const bad of [
    { type: "SYSTEM" },
    { content: " " },
    { content: "a".repeat(4001) },
  ])
    await api(a, m, { ...send, ...bad }).expect(400);
  const mid = (await api(a, m, send).expect(200)).body.id;
  assert.equal((await api(a, m, send)).body.id, mid);
  const msg = "messages/" + mid;
  await api(x, msg + "/attachments").expect(404);
  await api(b, msg, { content: "não" }, "patch").expect(404);
  await api(x, msg, undefined, "delete").expect(404);
  await api(b, msg + "/report", { reason: "SPAM" }).expect(204);
  await api(a, msg, { content: "teste" }, "patch").expect(204);
  await api(b, msg + "/delivered", {}).expect(204);
  await api(b, c + "/read", { messageId: mid }).expect(204);
  assert.equal((await api(b, c)).body.unread, 0);
  const block = "users/" + a + "/block";
  await api(b, block, {}).expect(204);
  await api(a, m, { ...send, clientId: uid() }).expect(403);
  await api(b, block, undefined, "delete").expect(204);
  await api(a, m, { ...send, clientId: uid() }).expect(200);
  const history = (await api(b, m)).body;
  assert.equal(history.length, 2);
  assert.equal((await api(b, m + "?before=" + history[0].seq)).body[0].id, mid);
  await api(a, msg, undefined, "delete").expect(204);
  assert.equal((await api(b, m)).body[1].content, null);
  const files = new Map();
  let ttl,
    failUpload = false;
  const client = {
    storage: {
      getBucket: async () => ({
        data: {
          public: false,
          file_size_limit: 5242880,
          allowed_mime_types: ["image/webp"],
        },
      }),
      from: () => ({
        upload: async (path, bytes) => {
          files.set(path, bytes);
          return { error: failUpload };
        },
        createSignedUrl: async (path, seconds) => {
          ttl = seconds;
          return { data: { signedUrl: "https://example.invalid/" + path } };
        },
        remove: async (paths) => {
          paths.forEach((p) => files.delete(p));
          return {};
        },
      }),
    },
  };
  await configure(client);
  const picture = await sharp({
    create: { width: 5, height: 5, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  const upload = (who) =>
    request(app)
      .post("/" + c + "/attachments")
      .set("user", who)
      .field("clientId", uid())
      .field("content", "")
      .attach("images", picture, "teste.png");
  await upload(a).expect(403);
  await pg.exec("reset role");
  await db.$executeRaw`insert into rw_chat.approved_images values(${createHash("sha256").update(picture).digest("hex")})`;
  await pg.exec("set role reworker_backend");
  await upload(x).expect(404);
  failUpload = true;
  await upload(b).expect(503);
  failUpload = false;
  const photo = (await upload(b).expect(200)).body.id;
  await api(x, "messages/" + photo + "/attachments").expect(404);
  assert.equal(
    (await api(a, "messages/" + photo + "/attachments")).body.length,
    1,
  );
  assert.equal(ttl, 60);
  await pg.exec(
    "reset role;update rw_chat.orphan_queue set due=now()-interval '1 day';set role reworker_backend",
  );
  await cleanup(db);
  assert.equal(files.size, 1);
  const event = {
    actor: a,
    requestId: r,
    eventId: uid(),
    type: "BOOKING_CREATED",
    startsAt: new Date(Date.now() + 90000000).toISOString(),
  };
  for (let i = 0; i < 2; i++)
    await db.$transaction((tx) => serviceEvent(tx, event));
  await db.$transaction((tx) =>
    serviceEvent(tx, { ...event, eventId: uid(), type: "SERVICE_CANCELLED" }),
  );
  await api(a, m, { ...send, clientId: uid() }).expect(403);
  assert.equal(
    (
      await db.$queryRaw`select * from rw_chat.notification_outbox where processed_at is null and event_type='BOOKING_REMINDER'`
    ).length,
    0,
  );
  await api(
    a,
    "notifications/preferences",
    { messages: false },
    "patch",
  ).expect(204);
  assert.equal(
    (await api(a, "notifications/preferences")).body.messages,
    false,
  );
  assert.equal(
    await processOne(db, () => {
      throw Error("synthetic");
    }),
    false,
  );
  assert.equal(
    (
      await db.$queryRaw`select * from rw_chat.notification_outbox where attempts=1 and processed_at is null`
    ).length,
    1,
  );
  await db.$executeRaw`update rw_chat.notification_outbox set available_at=now() where attempts=1`;
  for (let i = 0; i < 50 && (await processOne(db, () => {})); i++) {}
  const ns = (await api(b, "notifications")).body;
  assert.equal(ns.length, 4);
  await api(x, "notifications/" + ns[0].id + "/read", {}).expect(404);
  await api(b, "notifications/" + ns[0].id + "/read", {}).expect(204);
  assert.equal((await api(b, "notifications/unread-count")).body.count, 3);
  await api(b, "notifications/read-all", {}).expect(204);
  assert.equal((await api(b, "notifications/unread-count")).body.count, 0);
  assert.equal(
    (
      await db.$queryRaw`select has_table_privilege('anon','rw_chat.messages','select') ok`
    )[0].ok,
    false,
  );
  assert.equal(
    (await api(a, "notifications")).body.some((n) => n.type === "NEW_MESSAGE"),
    false,
  );
  await api(b, "notifications/" + ns[0].id + "/archive", {}).expect(204);
  assert.equal((await api(b, "notifications")).body.length, 3);
  for (let i = 0; i < 31; i++) await api(x, m, send);
  await api(x, m, send).expect(429);
  let valid = true;
  db.refresh_tokens = {
    findFirst: async () => (valid ? { user_id: a } : null),
  };
  const token = (expiresIn) =>
    jwt.sign({ sid: uid(), sub: a }, process.env.JWT_ACCESS_SECRET, {
      expiresIn,
    });
  assert.equal(await session(db, token(-5)), undefined);
  const second = uid();
  await pg.exec("reset role");
  await db.$executeRaw`insert into rw_chat.request_links values(${second},${a},${b},'Outro')`;
  await pg.exec("set role reworker_backend");
  const thread = (
    await api(a, "requests/" + second + "/conversation", {}).expect(200)
  ).body.id;
  db.refresh_tokens.findFirst = async ({ where }) =>
    valid ? { user_id: where.user_id } : null;
  const { createApp } = await import("../app.js");
  const real = createApp(db);
  const server = real.listen(0, "127.0.0.1");
  t.after(() => server.close());
  const route = "/api/v1/conversations/" + thread + "/messages";
  await request(real).get(route).expect(401);
  const signed = (user) =>
    jwt.sign({ sid: uid(), sub: user }, process.env.JWT_ACCESS_SECRET, {
      expiresIn: 120,
    });
  const auth = (user) => "rw_access=" + signed(user);
  await request(real).get(route).set("cookie", auth(x)).expect(404);
  await request(real).get(route).set("cookie", auth(a)).expect(200);
  await request(real).post(route).set("cookie", auth(a)).send(send).expect(403);
  process.env.NODE_ENV = "production";
  await request(real).get(route).set("cookie", auth(a)).expect(403);
  process.env.NODE_ENV = "test";
  startChat(server, db);
  if (!server.listening) await once(server, "listening");
  const connect = (origin, user = a) =>
    new WebSocket("ws://127.0.0.1:" + server.address().port + "/api/v1/live", {
      origin,
      headers: { cookie: auth(user) },
    });
  await assert.rejects(once(connect("http://invalid.local"), "open"));
  const ws = connect(process.env.FRONTEND_URL);
  await once(ws, "message");
  const other = connect(process.env.FRONTEND_URL, b);
  const outsider = connect(process.env.FRONTEND_URL, x);
  t.after(() => [ws, other, outsider].forEach((s) => s.terminate()));
  await Promise.all([once(other, "message"), once(outsider, "message")]);
  let leaked = false;
  outsider.on("message", () => {
    leaked = true;
  });
  const nextTyping = once(other, "message", {
    signal: AbortSignal.timeout(3000),
  });
  outsider.send(JSON.stringify({ conversation: thread, typing: true }));
  ws.send(JSON.stringify({ conversation: thread, typing: true }));
  const typing = JSON.parse((await nextTyping)[0].toString());
  assert.equal(typing.conversation, thread);
  assert.equal(typing.typing, true);
  const eventReceived = once(other, "message", {
    signal: AbortSignal.timeout(6000),
  });
  await request(real)
    .post(route)
    .set("origin", process.env.FRONTEND_URL)
    .set("cookie", auth(a))
    .send(send)
    .expect(200);
  const signal = JSON.parse((await eventReceived)[0].toString());
  assert.ok(signal.id);
  assert.equal(signal.content, undefined);
  assert.equal(leaked, false);
  other.close();
  await once(other, "close");
  await request(real)
    .post(route)
    .set("origin", process.env.FRONTEND_URL)
    .set("cookie", auth(a))
    .send({ ...send, clientId: uid() })
    .expect(200);
  const reconnected = connect(process.env.FRONTEND_URL, b);
  await once(reconnected, "message");
  assert.equal(
    (await request(real).get(route).set("cookie", auth(b))).body.length,
    2,
  );
  reconnected.close();
  outsider.close();
  ws.close();
  await once(ws, "close");
  valid = false;
  assert.equal(await session(db, token(120)), undefined);
  server.close();
});
