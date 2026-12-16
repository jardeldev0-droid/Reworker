import { recovery } from "./recovery.js";
import { enabled as bookingsEnabled } from "./bookings/stateMachine.js";
import { bookingRoutes } from "./bookings/routes.js";
import { professionalRoutes } from "./professional/routes.js";
import { media } from "./professional/media.js";
import { chatRoutes, allowed } from "./chat/routes.js";
import { geoRoutes } from "./geo.js";
import express from "express";
import { linkedinRoutes } from "./linkedin.js";
import cors from "cors";
import cookieParser from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { registration, login, profile } from "./validation.js";

const {
  JWT_ACCESS_SECRET: access,
  JWT_REFRESH_SECRET: refresh,
  FRONTEND_URL: origin,
} = process.env;
if (
  !origin ||
  !access ||
  !refresh ||
  access === refresh ||
  Math.min(access.length, refresh.length) < 32
)
  throw new Error("Confira a origem e os segredos de autenticação.");
const cookie = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/api/v1",
};
const digest = (token) => createHash("sha256").update(token).digest("hex");
const denied = (res) =>
  res.status(401).json({ message: "Sessão inválida ou expirada." });
const activeServices = {
  where: { service_categories: { is_active: true } },
  select: { category_id: true, description: true, base_price: true },
};
const professional = {
  id: true,
  bio: true,
  availability_status: true,
  verification_status: true,
  hourly_rate: true,
  experience_years: true,
  professional_services: activeServices,
};
const personal = {
  avatar_url: true,
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  client_profiles: { select: { id: true } },
  professional_profiles: { select: professional },
};

function verify(token, secret) {
  try {
    return jwt.verify(token, secret, { algorithms: ["HS256"] });
  } catch {
    return null;
  }
}

async function issue(tx, userId) {
  const sid = randomUUID();
  const token = jwt.sign({ sub: userId, sid }, refresh, { expiresIn: "7d" });
  await tx.refresh_tokens.create({
    data: {
      id: sid,
      user_id: userId,
      token_hash: digest(token),
      expires_at: new Date(jwt.decode(token).exp * 1000),
    },
  });
  return {
    access: jwt.sign({ sub: userId, sid }, access, { expiresIn: "15m" }),
    refresh: token,
  };
}

function setSession(res, session) {
  res.cookie("rw_access", session.access, { ...cookie, maxAge: 900000 });
  res.cookie("rw_refresh", session.refresh, { ...cookie, maxAge: 604800000 });
}

function send(res, session) {
  setSession(res, session);
  res.status(204).end();
}

export function createApp(db) {
  const app = express();
  const api = express.Router();
  if (process.env.TRUSTED_PROXY_CIDRS)
    app.set(
      "trust proxy",
      process.env.TRUSTED_PROXY_CIDRS.split(",").map((v) => v.trim()),
    );
  app.get("/api/v1/health", (_req, res) =>
    res.set("Cache-Control", "no-store").json({ ok: true }),
  );
  app.disable("x-powered-by");
  app.use(cors({ origin, credentials: true }));
  app.use("/api/v1", api);
  api.use(
    (req, res, next) => {
      res.set("Cache-Control", "no-store");
      if (req.method !== "GET" && req.get("Origin") !== origin)
        return res.status(403).json({ message: "Origem não autorizada." });
      next();
    },
    express.json({ limit: "16kb" }),
    cookieParser(),
  );

  api.use(
    ["/auth/register", "/auth/login", "/auth/linkedin/start"],
    rateLimit({
      windowMs: 600000,
      limit: 20,
      skipSuccessfulRequests: true,
      message: { message: "Muitas tentativas. Aguarde alguns minutos." },
    }),
  );
  recovery(api, db, origin);
  linkedinRoutes(api, { db, cookie, origin, issue, setSession });
  api.post("/auth/register", async (req, res) => {
    const { password, terms, ...data } = registration.parse(req.body);
    const password_hash = await bcrypt.hash(password, 12);
    const session = await db.$transaction(async (tx) => {
      const user = await tx.users.create({
        data: {
          ...data,
          password_hash,
          terms_accepted_at: terms ? new Date() : undefined,
          terms_version: "school-v2",
          user_preferences: { create: {} },
          ...(data.role === "CLIENT"
            ? { client_profiles: { create: {} } }
            : { professional_profiles: { create: {} } }),
        },
        select: { id: true },
      });
      return issue(tx, user.id);
    });
    send(res, session);
  });

  api.post("/auth/login", async (req, res) => {
    const { identifier, password } = login.parse(req.body);
    const user = await db.users.findUnique({
      where: identifier.includes("@")
        ? { email: identifier }
        : { cpf: identifier },
      select: { id: true, is_active: true, password_hash: true },
    });
    if (
      !user?.is_active ||
      !user.password_hash ||
      !(await bcrypt.compare(password, user.password_hash))
    )
      return res
        .status(401)
        .json({ message: "E-mail, CPF ou senha incorretos." });
    send(res, await issue(db, user.id));
  });

  api.post("/auth/refresh", async (req, res) => {
    const token = req.cookies.rw_refresh;
    const payload = verify(token, refresh);
    if (!payload) return denied(res);
    const session = await db.$transaction(async (tx) => {
      const old = await tx.refresh_tokens.updateMany({
        where: {
          id: payload.sid,
          user_id: payload.sub,
          token_hash: digest(token),
          revoked_at: null,
          expires_at: { gt: new Date() },
          users: { is_active: true },
        },
        data: { revoked_at: new Date() },
      });
      return old.count ? issue(tx, payload.sub) : null;
    });
    if (!session) return denied(res);
    send(res, session);
  });

  api.post("/auth/logout", async (req, res) => {
    if (req.cookies.rw_refresh)
      await db.refresh_tokens.updateMany({
        where: { token_hash: digest(req.cookies.rw_refresh), revoked_at: null },
        data: { revoked_at: new Date() },
      });
    res
      .clearCookie("rw_access", cookie)
      .clearCookie("rw_refresh", cookie)
      .status(204)
      .end();
  });

  api.use(async (req, res, next) => {
    const payload = verify(req.cookies.rw_access, access);
    if (!payload) return denied(res);
    const session = await db.refresh_tokens.findFirst({
      where: {
        id: payload.sid,
        user_id: payload.sub,
        revoked_at: null,
        expires_at: { gt: new Date() },
        users: { is_active: true },
      },
      select: { user_id: true },
    });
    if (!session) return denied(res);
    req.userId = session.user_id;
    next();
  });

  api.post("/me/privacy", async (req, res) => {
    if (process.env.PRIVACY_REQUESTS !== "enabled")
      return res.status(503).json({ message: "Canal indisponível." });
    const kind = z.enum(["deletion", "correction"]).parse(req.body?.kind);
    await db.$executeRaw`insert into rw_pro.privacy_requests(user_id,kind) values(${req.userId}::uuid,${kind}) on conflict do nothing`;
    res.status(202).json({ message: "Solicitação registrada para análise." });
  });
  api.get(["/me", "/auth/me"], async (req, res) => {
    res.json(
      await media(db).photo(
        await db.users.findUniqueOrThrow({
          where: { id: req.userId },
          select: personal,
        }),
      ),
    );
  });

  api.patch("/me", async (req, res) => {
    const { name, phone, bio, availability, categories } = profile.parse(
      req.body,
    );
    const result = await db.$transaction(async (tx) => {
      const where = { id: req.userId };
      const user = await tx.users.update({
        where,
        data: { name, phone },
        select: personal,
      });
      const pro = user.professional_profiles;
      if (!pro) return user;
      if (categories) {
        const count = await tx.service_categories.count({
          where: { id: { in: categories }, is_active: true },
        });
        if (count !== categories.length) throw new Error("CATEGORY");
        await tx.professional_services.deleteMany({
          where: {
            professional_id: pro.id,
            category_id: { notIn: categories },
            service_categories: { is_active: true },
          },
        });
        if (categories.length)
          await tx.professional_services.createMany({
            data: categories.map((category_id) => ({
              professional_id: pro.id,
              category_id,
            })),
            skipDuplicates: true,
          });
      }
      await tx.professional_profiles.update({
        where: { id: pro.id },
        data: { bio, availability_status: availability },
      });
      return tx.users.findUniqueOrThrow({ where, select: personal });
    });
    res.json(await media(db).photo(result));
  });

  api.get("/categories", async (req, res) => {
    res.json(
      await db.service_categories.findMany({
        where: { is_active: true },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          slug: true,
          description: true,
          icon: true,
        },
      }),
    );
  });
  api.get("/communication", async (req, res) => {
    const enabled = await allowed(db, req.userId);
    res.json({ enabled, bookingsEnabled: enabled && bookingsEnabled() });
  });
  api.use(bookingRoutes(db));
  api.use(chatRoutes(db));
  const geography = express.Router();
  geoRoutes(geography, db);
  api.use(geography);
  api.use(professionalRoutes(db));
  api.use((req, res) =>
    res.status(404).json({ message: "Rota da API indisponível." }),
  );
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (
      err instanceof z.ZodError ||
      err.status === 400 ||
      err.message === "CATEGORY"
    )
      return res.status(400).json({
        message:
          "Confira os dados informados, incluindo telefone, CPF e senha.",
      });
    if (err.code === "P2002")
      return res
        .status(409)
        .json({ message: "E-mail, CPF ou telefone já cadastrado." });
    console.error("Erro na API", err.code || err.name);
    res.status(500).json({ message: "Não foi possível concluir a operação." });
  });
  return app;
}
