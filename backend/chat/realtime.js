import { WebSocketServer } from "ws";
import { parseCookie } from "cookie";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { allowed, member } from "./routes.js";
import { processOne } from "./events.js";
import { supabase, configure, cleanup } from "./storage.js";

export async function session(db, token) {
  let claim;
  try {
    claim = jwt.verify(token, process.env.JWT_ACCESS_SECRET, {
      algorithms: ["HS256"],
    });
  } catch {
    return;
  }
  if (!claim.sid || !claim.sub || !claim.exp) return;
  const valid = await db.refresh_tokens.findFirst({
    where: {
      id: claim.sid,
      user_id: claim.sub,
      revoked_at: null,
      expires_at: { gt: new Date() },
      users: { is_active: true },
    },
    select: { user_id: true },
  });
  if (valid && (await allowed(db, valid.user_id))) return valid.user_id;
}
const typing = z
  .object({ conversation: z.uuid(), typing: z.boolean() })
  .strict();
export function startChat(server, db) {
  if (
    process.env.CHAT_MODE !== "synthetic" ||
    process.env.NODE_ENV === "production"
  )
    return;
  const hub = new WebSocketServer({ noServer: true, maxPayload: 512 });
  let live = false,
    channel;
  const active = process.env.REALTIME_ENABLED === "true" && supabase;
  async function relay(payload) {
    for (const socket of hub.clients) {
      if (socket.user !== payload.user) continue;
      if (!(await session(db, socket.token))) {
        socket.close(4001);
        continue;
      }
      socket.send(
        JSON.stringify({
          id: payload.id,
          conversation: payload.conversation,
          typing: payload.typing,
        }),
      );
    }
  }
  configure().catch(() => console.warn("Storage indisponível"));
  if (active) {
    channel = supabase.channel("rw06:internal", { config: { private: true } });
    channel
      .on("broadcast", { event: "sync" }, ({ payload }) =>
        relay(payload).catch(() => {}),
      )
      .subscribe((status) => {
        live = status === "SUBSCRIBED";
        for (const s of hub.clients) s.send(JSON.stringify({ live }));
      });
  }
  server.on("upgrade", async (req, socket, head) => {
    try {
      if (
        req.url !== "/api/v1/live" ||
        req.headers.origin !== process.env.FRONTEND_URL
      )
        return socket.destroy();
      const token = parseCookie(req.headers.cookie || "").rw_access;
      const user = await session(db, token);
      if (!user) return socket.destroy();
      hub.handleUpgrade(req, socket, head, (s) => {
        Object.assign(s, { user, token, alive: true });
        s.on("error", () => s.terminate());
        s.on("pong", () => {
          s.alive = true;
        });
        s.send(JSON.stringify({ live: !!live }));
        let last = 0;
        s.on("message", async (data) => {
          if (Date.now() - last < 350) return;
          last = Date.now();
          try {
            const input = typing.parse(JSON.parse(data.toString()));
            if (!(await session(db, token))) return s.close(4001);
            const { peer } = await db.$transaction((tx) =>
              member(tx, input.conversation, user, true),
            );
            const payload = { ...input, id: randomUUID(), user: peer };
            await relay(payload);
            if (live)
              await channel.send({ type: "broadcast", event: "sync", payload });
          } catch {
            return;
          }
        });
      });
    } catch {
      socket.destroy();
    }
  });
  const pulse = setInterval(() => {
    for (const s of hub.clients) {
      if (!s.alive) {
        s.terminate();
        continue;
      }
      s.alive = false;
      s.ping();
      session(db, s.token)
        .then((u) => {
          if (!u) s.close(4001);
        })
        .catch(() => s.terminate());
    }
  }, 25000);
  let busy = false;
  const timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      for (let i = 0; i < 30; i++) {
        let local;
        const done = await processOne(db, async (tx, p) => {
          local = p;
          if (active)
            await tx.$queryRaw`select rw_chat.dispatch(${p.user}::uuid,${p.id}::uuid)::text`;
        });
        if (!done) break;
        if (local) await relay(local);
      }
    } catch {
      console.warn("Fila temporariamente indisponível");
    } finally {
      busy = false;
    }
  }, 1500);
  const clean = setInterval(() => cleanup(db).catch(() => {}), 60000);
  server.once("close", () => {
    clearInterval(clean);
    clearInterval(timer);
    clearInterval(pulse);
    hub.close();
    if (channel) supabase.removeChannel(channel);
  });
}
