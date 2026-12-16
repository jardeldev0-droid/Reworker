import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import request from "supertest";
import { chromium, firefox } from "playwright-core";
import { preview } from "vite";
import { once } from "node:events";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";

test("Sessão, recuperação e proxy local com banco descartável em memória", async (t) => {
  const origin = "http://127.0.0.1:4195";
  Object.assign(process.env, {
    NODE_ENV: "production",
    FRONTEND_URL: origin,
    JWT_ACCESS_SECRET: randomBytes(32).toString("hex"),
    JWT_REFRESH_SECRET: randomBytes(32).toString("hex"),
    CHAT_MODE: "disabled",
    BOOKINGS_MODE: "disabled",
    MAIL_ENDPOINT: "",
    TRUSTED_PROXY_CIDRS: "",
  });
  const { createApp } = await import("./app.js");
  let account, reset, mail;
  const sessions = [];
  const db = {
    $transaction: (fn) => fn(db),
    $queryRaw: async () => [],
    users: {
      create: async ({ data }) =>
        (account = { id: randomUUID(), ...data, is_active: true }),
      findUnique: async ({ where }) =>
        where.email === account.email ? account : null,
      findUniqueOrThrow: async () => ({
        id: account.id,
        name: account.name,
        role: "CLIENT",
        avatar_url: null,
      }),
      update: async ({ data }) => Object.assign(account, data),
    },
    service_categories: { findMany: async () => [] },
    refresh_tokens: {
      create: async ({ data }) => sessions.push(data),
      findFirst: async ({ where }) =>
        sessions.find((s) => s.id === where.id && !s.revoked_at),
      updateMany: async ({ where, data }) => {
        const matches = sessions.filter(
          (s) =>
            !s.revoked_at &&
            (!where.token_hash || where.token_hash === s.token_hash) &&
            (!where.user_id || s.user_id === where.user_id),
        );
        matches.forEach((s) => Object.assign(s, data));
        return { count: matches.length };
      },
    },
    password_reset_tokens: {
      create: async ({ data }) => (reset = data),
      findUnique: async ({ where }) =>
        where.token_hash === reset.token_hash ? reset : null,
      updateMany: async ({ data }) => {
        if (reset.used_at) return { count: 0 };
        Object.assign(reset, data);
        return { count: 1 };
      },
    },
  };
  const app = createApp(db),
    api = request(app),
    user = {
      name: "Aluno Teste",
      email: "teste@example.invalid",
      phone: "81900000000",
      role: "CLIENT",
      password: "Teste-local-2026",
      terms: true,
    };
  const post = (path, data) =>
    api
      .post("/api/v1/auth/" + path)
      .set("Origin", origin)
      .send(data);
  await api.get("/api/v1/health").expect(200, { ok: true });
  await api.post("/api/v1/auth/login").send({}).expect(403);
  await post("register", { ...user, email: "professor@reworker.demo" }).expect(
    400,
  );
  const registered = await post("register", user).expect(204);
  const cookies = registered.headers["set-cookie"];
  assert.ok(
    cookies.every(
      (c) =>
        c.includes("Secure") &&
        c.includes("HttpOnly") &&
        c.includes("SameSite=Lax") &&
        c.includes("Path=/api/v1"),
    ),
  );
  await post("recover", { email: user.email }).expect(503);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const config = JSON.parse(readFileSync("../vercel.json"));
  assert.equal(config.rewrites[0].source, "/api/v1/:path*");
  assert.equal(config.rewrites[1].destination, "/index.html");
  const proxy = await preview({
    root: resolve(".."),
    configFile: false,
    preview: {
      host: "127.0.0.1",
      port: 4195,
      strictPort: true,
      proxy: { "/api/v1": "http://127.0.0.1:" + server.address().port },
    },
  });
  t.after(() => proxy.close());
  const browser =
    process.env.RW_BROWSER === "firefox"
      ? await firefox.launch()
      : await chromium.launch({
          channel: process.env.RW_BROWSER || "chrome",
          args: ["--test-third-party-cookie-phaseout"],
        });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(7000);
  await page.route("https://**", (r) => r.abort());
  await page.goto(origin + "/dashboard");
  await page.waitForURL("**/login?session=missing");
  await page.fill("[name=identifier]", user.email);
  await page.fill("[name=password]", user.password);
  await page.getByText("Entrar na conta").click();
  const loaded = () =>
    page
      .getByText(user.name, { exact: false })
      .first()
      .waitFor({ state: "attached" });
  await loaded();
  await page.reload();
  await loaded();
  await page.route("**/api/v1/me", (r) => r.fulfill({ status: 503 }));
  await page.reload();
  await page
    .getByText("Serviço temporariamente indisponível.", { exact: false })
    .waitFor();
  assert.equal(page.url(), origin + "/dashboard");
  await page.unroute("**/api/v1/me");
  await page.context().clearCookies({ name: "rw_access" });
  await page.reload();
  await loaded();
  assert.ok(
    (await page.context().cookies()).some((c) => c.name === "rw_access"),
  );
  assert.equal(
    await page.evaluate(
      async () =>
        (await fetch("/api/v1/auth/logout", { method: "POST" })).status,
    ),
    204,
  );
  await page.reload();
  await page.waitForURL("**/login?session=expired");
  Object.assign(process.env, {
    MAIL_ENDPOINT: "https://mail.invalid",
    MAIL_FROM: "noreply@example.invalid",
    MAIL_TOKEN: "test",
  });
  const { recovery } = await import("./recovery.js");
  const express = (await import("express")).default;
  const router = express();
  router.use(express.json());
  recovery(router, db, origin, async (_, options) => {
    mail = JSON.parse(options.body);
    return { ok: true };
  });
  const recover = (email) =>
    request(router).post("/auth/recover").send({ email }).expect(202);
  assert.deepEqual(
    (await recover("nobody@example.invalid")).body,
    (await recover(user.email)).body,
  );
  const token = mail.text.split("#")[1];
  assert.notEqual(reset.token_hash, token);
  const change = () =>
    request(router)
      .post("/auth/reset")
      .send({ token, password: "Nova-senha-2026" });
  await change().expect(204);
  await change().expect(400);
  assert.ok(sessions.every((s) => s.revoked_at));
  await post("login", {
    identifier: user.email,
    password: user.password,
  }).expect(401);
  await post("login", {
    identifier: user.email,
    password: "Nova-senha-2026",
  }).expect(204);
});
