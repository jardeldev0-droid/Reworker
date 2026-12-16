import multer from "multer";
import sharp from "sharp";
import { createHash, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { failure } from "./events.js";
const limit = 5242880;
const mime = ["image/jpeg", "image/png", "image/webp"];
const bucket = "chat-attachments";
export const supabase =
  process.env.SUPABASE_SECRET_KEY &&
  process.env.SUPABASE_URL === "https://ychtjkibkypfixcvymfn.supabase.co"
    ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;
let storage;
export async function configure(client = supabase) {
  if (!client) return;
  const s = client.storage;
  const found = await s.getBucket(bucket);
  if (!found.data) {
    const created = await s.createBucket(bucket, {
      public: false,
      fileSizeLimit: limit,
      allowedMimeTypes: mime,
    });
    if (created.error) failure(503);
  } else if (
    found.data.public ||
    Number(found.data.file_size_limit) !== limit ||
    !found.data.allowed_mime_types?.every((t) => mime.includes(t))
  )
    failure(503);
  storage = s.from(bucket);
}
export const upload = multer({
  limits: { fileSize: limit, files: 3, fields: 3, fieldSize: 16000 },
}).array("images", 3);
export async function sanitize(file) {
  if (!mime.includes(file.mimetype) || file.buffer.length > limit) failure(400);
  try {
    const img = sharp(file.buffer, {
      limitInputPixels: 16000000,
      failOn: "warning",
    });
    const meta = await img.metadata();
    if ("image/" + meta.format !== file.mimetype || (meta.pages || 1) > 1)
      failure(400);
    const out = await img.rotate().webp().toBuffer();
    if (out.length > limit) failure(400);
    return out;
  } catch {
    failure(400);
  }
}
export async function prepare(db, c, m, files) {
  if (!storage) failure(503);
  if (!files.length) failure(400);
  const result = [];
  for (const f of files) {
    const hash = createHash("sha256").update(f.buffer).digest("hex");
    if (
      !(
        await db.$queryRaw`select 1 from rw_chat.approved_images where sha256=${hash}`
      ).length
    )
      failure(403);
    const data = await sanitize(f);
    const path = c + "/" + m + "/" + randomUUID() + ".webp";
    await db.$executeRaw`insert into rw_chat.orphan_queue(path) values(${path})`;
    const { error } = await storage.upload(path, data, {
      contentType: "image/webp",
      cacheControl: "0",
    });
    if (error) failure(503);
    result.push({ path, size: data.length });
  }
  return result;
}
export async function sign(rows) {
  if (!storage) failure(503);
  return Promise.all(
    rows.map(async (r) => {
      const { data, error } = await storage.createSignedUrl(r.object_path, 60);
      if (error) failure(503);
      return data.signedUrl;
    }),
  );
}
export async function cleanup(db) {
  if (!storage) return;
  const due =
    await db.$queryRaw`select path from rw_chat.orphan_queue where due<now() limit 20`;
  for (const { path } of due) {
    const { error } = await storage.remove([path]);
    if (!error)
      await db.$executeRaw`delete from rw_chat.orphan_queue where path=${path}`;
  }
}
