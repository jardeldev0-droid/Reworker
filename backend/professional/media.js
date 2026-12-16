import { randomUUID } from "node:crypto";
import sharp from "sharp";
import multer from "multer";
import { supabase } from "../chat/storage.js";
import { fail } from "./validation.js";
export const portfolio = "professional-portfolios",
  avatars = "account-avatars";
export const fileLimit = 5 * 1024 * 1024,
  maxWorks = 20;
export const upload = multer({
  limits: { fileSize: fileLimit, files: 1, fields: 2, fieldSize: 9000 },
}).single("image");
export async function optimize(file, avatar) {
  if (
    !file ||
    file.buffer.length > fileLimit ||
    !["image/png", "image/jpeg", "image/webp"].includes(file.mimetype)
  )
    fail(400, "Use JPEG, PNG ou WebP até 5 MB.");
  try {
    const source = sharp(file.buffer, {
      limitInputPixels: 20000000,
      failOn: "warning",
    });
    const info = await source.metadata();
    if (file.mimetype !== "image/" + info.format || (info.pages || 1) > 1)
      throw Error();
    const size = avatar ? 384 : 1440;
    const bytes = await source
      .rotate()
      .resize(size, size, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 82 })
      .toBuffer();
    if (bytes.length > fileLimit) throw Error();
    return bytes;
  } catch {
    fail(400, "Imagem inválida ou muito grande.");
  }
}
export function media(db, client = supabase) {
  const bucket = (name) => {
    if (!client) fail(503, "Armazenamento indisponível.");
    return client.storage.from(name);
  };
  async function reserve(tx, name, path) {
    if (path && !path.startsWith("data:"))
      await tx.$executeRaw`insert into rw_pro.media_cleanup(bucket,path) values(${name},${path}) on conflict do nothing`;
  }
  async function save(name, id, file, commit) {
    const bytes = await optimize(file, name === avatars);
    const storage = bucket(name);
    const path = id + "/" + randomUUID() + ".webp";
    await reserve(db, name, path);
    const { error } = await storage.upload(path, bytes, {
      contentType: "image/webp",
      cacheControl: "60",
    });
    if (error) fail(503, "Falha no envio da imagem.");
    return db.$transaction(async (tx) => {
      const result = await commit(tx, path, bytes.length);
      await tx.$executeRaw`delete from rw_pro.media_cleanup where bucket=${name} and path=${path}`;
      return result;
    });
  }
  async function urls(name, paths) {
    if (!client || !paths.length) return {};
    const { data, error } = await bucket(name).createSignedUrls(paths, 600);
    if (error || !data) return {};
    return Object.fromEntries(data.map((x) => [x.path, x.signedUrl]));
  }
  async function photo(account) {
    const path = account.avatar_url;
    if (!path || path.startsWith("data:image/jpeg;base64,")) return account;
    return {
      ...account,
      avatar_url: path.startsWith(account.id + "/")
        ? ((await urls(avatars, [path]))[path] ?? null)
        : null,
    };
  }
  async function avatar(id, file, remove = false) {
    async function change(tx, path) {
      const [u] =
        await tx.$queryRaw`select avatar_url from users where id=${id}::uuid for update`;
      if (u.avatar_url?.startsWith(id + "/"))
        await reserve(tx, avatars, u.avatar_url);
      await tx.$executeRaw`update users set avatar_url=${path} where id=${id}::uuid`;
    }
    if (remove) return db.$transaction((tx) => change(tx, null));
    if (!client) {
      // Keep the existing inline JPEG format for installations without Storage.
      const image = await optimize(file, true);
      const jpeg = await sharp(image)
        .flatten({ background: "#ffffff" })
        .jpeg({ quality: 82 })
        .toBuffer();
      const url = "data:image/jpeg;base64," + jpeg.toString("base64");
      return db.$transaction((tx) => change(tx, url));
    }
    return save(avatars, id, file, change);
  }
  async function clean() {
    if (!client) return;
    const due =
      await db.$queryRaw`select bucket,path from rw_pro.media_cleanup where due<=now() order by due limit 30`;
    for (const row of due) {
      const { error } = await bucket(row.bucket).remove([row.path]);
      if (!error)
        await db.$executeRaw`delete from rw_pro.media_cleanup where bucket=${row.bucket} and path=${row.path}`;
    }
  }
  return { save, urls, photo, avatar, clean, reserve };
}
