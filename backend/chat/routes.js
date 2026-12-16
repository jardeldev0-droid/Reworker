import { media, avatars } from "../professional/media.js";
import { z } from "zod";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { randomUUID } from "node:crypto";
import {
  changed,
  ensureConversation,
  enqueue,
  failure,
  options,
} from "./events.js";
import { upload, prepare, sign } from "./storage.js";

const uuid = z.uuid();
const cursor = z.coerce
  .number()
  .int()
  .positive()
  .default(Number.MAX_SAFE_INTEGER);
const body = z.string().trim().min(1).max(4000);
const input = z
  .object({
    clientId: uuid,
    content: z.string().trim().max(4000),
    reply: uuid.nullish(),
  })
  .strict();
export async function allowed(db, u) {
  if (
    process.env.CHAT_MODE !== "synthetic" ||
    process.env.NODE_ENV === "production"
  )
    return false;
  const [row] =
    await db.$queryRaw`select 1 from rw_chat.synthetic_users where user_id=${u}::uuid`;
  return !!row;
}
export async function member(tx, c, u, write = false) {
  const [row] =
    await tx.$queryRaw`select cv.id,cv.status,b.user_id peer from rw_chat.conversations cv join rw_chat.conversation_participants a on a.conversation_id=cv.id join rw_chat.conversation_participants b on b.conversation_id=cv.id and b.user_id<>a.user_id where cv.id=${c}::uuid and a.user_id=${u}::uuid for update of cv`;
  if (!row) failure();
  if (write) {
    const [block] =
      await tx.$queryRaw`select 1 from rw_chat.user_blocks where (blocker_id,blocked_id) in ((${u}::uuid,${row.peer}::uuid),(${row.peer}::uuid,${u}::uuid))`;
    if (block || row.status !== "ACTIVE") failure(403);
  }
  return row;
}
async function list(db, u, id, after) {
  const rows =
    await db.$queryRaw`select cv.id,cv.status,r.service,peer.name,peer.avatar_url,peer.id peer,
 a.archived_at,a.muted_until>now() muted,b.read_seq::text,b.delivered_seq::text,
 exists(select 1 from rw_chat.user_blocks where blocker_id=a.user_id and blocked_id=b.user_id) blocked,
 exists(select 1 from rw_chat.user_blocks where blocker_id=b.user_id and blocked_id=a.user_id) restricted,
 m.content preview,m.created_at,m.seq::text,
 (select count(*)::int from rw_chat.messages x where x.conversation_id=cv.id and x.seq>a.read_seq and x.sender_id is distinct from a.user_id and x.deleted_at is null) unread
 from rw_chat.conversation_participants a join rw_chat.conversations cv on a.conversation_id=cv.id
 join rw_chat.request_links r on r.id=cv.request_id join rw_chat.conversation_participants b on b.conversation_id=cv.id and a.user_id<>b.user_id join public.users peer on peer.id=b.user_id
 left join lateral(select case when deleted_at is not null then 'Mensagem removida' when content='' then 'Imagem' else left(content,90) end content,created_at,seq from rw_chat.messages where conversation_id=cv.id order by seq desc limit 1)m on true
 where a.user_id=${u}::uuid and (${id}::uuid is null or cv.id=${id}::uuid)
 and (${after}::uuid is null or (coalesce(m.seq,0),cv.id)<(coalesce((select max(seq) from rw_chat.messages where conversation_id=${after}::uuid and exists(select 1 from rw_chat.conversation_participants where user_id=${u}::uuid and conversation_id=${after}::uuid)),0),${after}::uuid)) order by m.seq desc nulls last,cv.id desc limit 40`;
  if (id && !rows.length) failure();
  const paths = rows
    .map((r) => r.avatar_url)
    .filter((path) => path && !path.startsWith("data:"));
  const signed = await media(db).urls(avatars, paths);
  for (const row of rows)
    if (row.avatar_url && !row.avatar_url.startsWith("data:"))
      row.avatar_url = signed[row.avatar_url] ?? null;
  return id ? rows[0] : rows;
}
export function chatRoutes(db) {
  const r = Router();
  r.use(
    [
      "/conversations",
      "/messages",
      "/notifications",
      "/requests/:id/conversation",
      "/users/me/blocks",
      "/users/:id/block",
    ],
    rateLimit({
      windowMs: 60000,
      limit: 240,
      keyGenerator: (req) => req.userId,
    }),
    async (req, res, next) => {
      if (!(await allowed(db, req.userId)))
        return res.status(403).json({ message: "Comunicação indisponível." });
      next();
    },
  );
  const wrap = (fn) => async (req, res) => {
    const result = await fn(
      req.userId,
      req.params.id ? uuid.parse(req.params.id) : null,
      req.body,
      req,
    );
    if (result === undefined) res.sendStatus(204);
    else res.json(result);
  };
  const action = (fn) =>
    wrap((u, c, b, req) =>
      db.$transaction(async (tx) => {
        await member(tx, c, u);
        await fn(tx, u, c, b, req);
        await changed(tx, c);
      }),
    );
  r.get(
    "/conversations",
    wrap((u, id, b, req) =>
      list(db, u, null, uuid.nullish().parse(req.query.after) ?? null),
    ),
  );
  r.get(
    "/conversations/:id",
    wrap((u, c) => list(db, u, c, null)),
  );
  r.post(
    "/requests/:id/conversation",
    wrap((u, id) => db.$transaction((tx) => ensureConversation(tx, id, u))),
  );
  for (const path of ["archive", "unarchive"])
    r.post(
      "/conversations/:id/" + path,
      action(async (tx, u, c) => {
        await tx.$executeRaw`update rw_chat.conversation_participants set archived_at=case when ${path === "archive"} then now() else null end where conversation_id=${c}::uuid and user_id=${u}::uuid`;
      }),
    );
  r.patch(
    "/conversations/:id/preferences",
    action(async (tx, u, c, b) => {
      await tx.$executeRaw`update rw_chat.conversation_participants set muted_until=case when ${z.boolean().parse(b?.muted)} then 'infinity'::timestamptz else null end where conversation_id=${c}::uuid and user_id=${u}::uuid`;
    }),
  );
  r.get(
    "/conversations/:id/messages",
    wrap(async (u, c, b, req) => {
      const before = cursor.parse(req.query.before);
      await db.$transaction((tx) => member(tx, c, u));
      return db.$queryRaw`select m.id,m.seq::text,m.sender_id,m.type,m.created_at,m.edited_at,m.deleted_at,
 case when m.deleted_at is null then m.content end content,
 case when p.deleted_at is null then left(p.content,100) end reply
 from rw_chat.messages m left join rw_chat.messages p on p.id=m.reply_id
 where m.conversation_id=${c}::uuid and m.seq<${before}::bigint and exists(select 1 from rw_chat.conversation_participants where conversation_id=m.conversation_id and user_id=${u}::uuid) order by m.seq desc limit 40`;
    }),
  );
  const send = wrap(async (u, c, b, req) => {
    const { content, clientId, reply } = input.parse(b);
    if (!req.files?.length) body.parse(content);
    const id = randomUUID();
    const prior = async (tx) => {
      await member(tx, c, u, true);
      const [old] =
        await tx.$queryRaw`select id from rw_chat.messages where conversation_id=${c}::uuid and sender_id=${u}::uuid and client_message_id=${clientId}::uuid`;
      return old;
    };
    let files = [];
    if (req.files) {
      const old = await db.$transaction(prior);
      if (old) return old;
      files = await prepare(db, c, id, req.files);
    }
    return db.$transaction(async (tx) => {
      const old = await prior(tx);
      if (old) return old;
      if (
        reply &&
        !(
          await tx.$queryRaw`select 1 from rw_chat.messages where conversation_id=${c}::uuid and id=${reply}::uuid and deleted_at is null`
        ).length
      )
        failure(400);
      await tx.$executeRaw`insert into rw_chat.messages(id,conversation_id,sender_id,client_message_id,type,content,reply_id) values(${id}::uuid,${c}::uuid,${u}::uuid,${clientId}::uuid,${files.length ? "IMAGE" : "TEXT"},${content},${reply ?? null}::uuid)`;
      for (const f of files) {
        await tx.$executeRaw`insert into rw_chat.message_attachments(message_id,uploaded_by,object_path,mime_type,file_size)values(${id}::uuid,${u}::uuid,${f.path},'image/webp',${f.size})`;
        await tx.$executeRaw`delete from rw_chat.orphan_queue where path=${f.path}`;
      }
      await tx.$executeRaw`update rw_chat.conversations set last_message_at=clock_timestamp() where id=${c}::uuid`;
      await enqueue(tx, c, "NEW_MESSAGE", id, u);
      await changed(tx, c, "message.created");
      return { id };
    });
  });
  const throttle = rateLimit({
    windowMs: 60000,
    limit: 30,
    keyGenerator: (req) => req.userId,
  });
  r.post("/conversations/:id/messages", throttle, send);
  r.post("/conversations/:id/attachments", throttle, upload, send);
  const message = (fn) =>
    wrap((u, id, b) =>
      db.$transaction(async (tx) => {
        const [m] =
          await tx.$queryRaw`select m.conversation_id c,m.sender_id sender,m.content,m.type,m.deleted_at from rw_chat.messages m join rw_chat.conversation_participants p on p.conversation_id=m.conversation_id where p.user_id=${u}::uuid and m.id=${id}::uuid for update of m`;
        if (!m) failure();
        return fn(tx, u, id, m, b);
      }),
    );
  r.get(
    "/messages/:id/attachments",
    message(async (tx, u, id, m) => {
      if (m.deleted_at) failure();
      return sign(
        await tx.$queryRaw`select object_path from rw_chat.message_attachments where message_id=${id}::uuid`,
      );
    }),
  );
  for (const method of ["patch", "delete"])
    r[method](
      "/messages/:id",
      message(async (tx, u, id, m, b) => {
        if (m.sender !== u || m.deleted_at) failure();
        await member(tx, m.c, u, method === "patch");
        if (method === "patch")
          await tx.$executeRaw`update rw_chat.messages set content=${body.parse(b?.content)},edited_at=now() where id=${id}::uuid`;
        else
          await tx.$executeRaw`update rw_chat.messages set deleted_at=now() where id=${id}::uuid`;
        await changed(
          tx,
          m.c,
          method === "patch" ? "message.updated" : "message.deleted",
        );
      }),
    );
  r.post(
    "/messages/:id/report",
    message(async (tx, u, id, m, b) => {
      if (!m.sender || m.sender === u) failure();
      const { reason, description } = z
        .object({
          reason: z.enum([
            "SPAM",
            "HARASSMENT",
            "FRAUD",
            "INAPPROPRIATE_CONTENT",
            "PRIVACY_VIOLATION",
            "OTHER",
          ]),
          description: z.string().max(1000).default(""),
        })
        .parse(b);
      await tx.$executeRaw`insert into rw_chat.message_reports(message_id,reporter_id,reason,description,evidence)values(${id}::uuid,${u}::uuid,${reason},${description},${m.content}) on conflict do nothing`;
    }),
  );
  async function receipt(tx, u, c, id, read) {
    const n =
      await tx.$executeRaw`update rw_chat.conversation_participants p set read_seq=case when ${read} then greatest(read_seq,m.seq) else read_seq end,delivered_seq=greatest(delivered_seq,m.seq)
 from rw_chat.messages m where m.id=${id}::uuid and m.conversation_id=p.conversation_id and p.conversation_id=${c}::uuid and p.user_id=${u}::uuid and (case when ${read} then read_seq else delivered_seq end)<m.seq`;
    if (n) await changed(tx, c, read ? "message.read" : "message.delivered");
  }
  r.post(
    "/messages/:id/delivered",
    message((tx, u, id, m) => receipt(tx, u, m.c, id, false)),
  );
  r.post(
    "/conversations/:id/read",
    wrap((u, c, b) =>
      db.$transaction(async (tx) => {
        await member(tx, c, u);
        await receipt(tx, u, c, uuid.parse(b?.messageId), true);
      }),
    ),
  );
  r.get(
    "/users/me/blocks",
    wrap(
      (u) =>
        db.$queryRaw`select blocked_id from rw_chat.user_blocks where blocker_id=${u}::uuid`,
    ),
  );
  for (const verb of ["post", "delete"])
    r[verb](
      "/users/:id/block",
      wrap((u, id) =>
        db.$transaction(async (tx) => {
          const pairs =
            await tx.$queryRaw`select c.id from rw_chat.conversations c join rw_chat.request_links r on r.id=c.request_id where (r.client_id,r.professional_id) in ((${u}::uuid,${id}::uuid),(${id}::uuid,${u}::uuid)) order by c.id for update of c`;
          if (!pairs.length) failure();
          if (verb === "post")
            await tx.$executeRaw`insert into rw_chat.user_blocks values(${u}::uuid,${id}::uuid) on conflict do nothing`;
          else
            await tx.$executeRaw`delete from rw_chat.user_blocks where blocker_id=${u}::uuid and blocked_id=${id}::uuid`;
          for (const p of pairs) await changed(tx, p.id);
        }),
      ),
    );
  r.get(
    "/notifications",
    wrap(
      (u, id, b, req) =>
        db.$queryRaw`select id,type,title,body,resource_id,created_at,read_at,seq::text from rw_chat.notifications n where user_id=${u}::uuid and archived_at is null and seq<${cursor.parse(req.query.before)}::bigint order by n.seq desc limit 40`,
    ),
  );
  r.get(
    "/notifications/unread-count",
    wrap(
      async (u) =>
        (
          await db.$queryRaw`select count(*)::int count from rw_chat.notifications where user_id=${u}::uuid and read_at is null and archived_at is null`
        )[0],
    ),
  );
  r.get(
    "/notifications/preferences",
    wrap(
      async (u) =>
        (
          await db.$queryRaw`select chat_options from public.user_preferences where user_id=${u}::uuid`
        )[0]?.chat_options ?? {},
    ),
  );
  r.patch(
    "/notifications/preferences",
    wrap(async (u, id, b) => {
      await db.$executeRaw`insert into public.user_preferences(user_id,chat_options)values(${u}::uuid,${JSON.stringify(options.parse(b))}::jsonb) on conflict(user_id) do update set chat_options=public.user_preferences.chat_options||excluded.chat_options`;
    }),
  );
  for (const path of ["read-all", ":id/read", ":id/archive"])
    r.post(
      "/notifications/" + path,
      wrap(async (u, id) =>
        db.$transaction(async (tx) => {
          const rows =
            await tx.$queryRaw`update rw_chat.notifications set read_at=coalesce(read_at,now()),archived_at=case when ${path.endsWith("archive")} then now() else archived_at end where user_id=${u}::uuid and (${id}::uuid is null or id=${id}::uuid) and archived_at is null returning resource_id`;
          if (id && !rows.length) failure();
          if (rows.length)
            await tx.$executeRaw`insert into rw_chat.notification_outbox(aggregate_id,recipient,event_type,deduplication_key)values(${rows[0].resource_id}::uuid,${u}::uuid,'notification.read',${randomUUID()})`;
        }),
      ),
    );
  r.use((err, req, res, next) => {
    if (
      err instanceof z.ZodError ||
      err.name === "MulterError" ||
      err.message === "chat"
    )
      return res.status(err.status || 400).json({
        message:
          err.status === 404
            ? "Recurso indisponível."
            : "Confira a mensagem e as permissões.",
      });
    next(err);
  });
  return r;
}
