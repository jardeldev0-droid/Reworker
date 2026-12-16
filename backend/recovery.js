import { randomBytes, createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { rateLimit } from "express-rate-limit";
import { email, registrationFields } from "./validation.js";

const digest = (value) => createHash("sha256").update(value).digest("hex");
export function recovery(api, db, origin, deliver = fetch) {
  const {
    MAIL_ENDPOINT: endpoint,
    MAIL_TOKEN: key,
    MAIL_FROM: from,
  } = process.env;
  api.use(
    ["/auth/recover", "/auth/reset"],
    rateLimit({
      limit: 10,
      windowMs: 900000,
      message: { message: "Muitas tentativas. Aguarde 15 minutos." },
    }),
  );
  api.post("/auth/recover", async (req, res) => {
    const address = email.parse(req.body?.email);
    if (!endpoint?.startsWith("https://") || !key || !from)
      return res
        .status(503)
        .json({ message: "Recuperação por e-mail indisponível." });
    async function enqueue() {
      const user = await db.users.findUnique({
        where: { email: address },
        select: { id: true, is_active: true },
      });
      if (!user?.is_active) return;
      const token = randomBytes(32).toString("hex");
      const token_hash = digest(token);
      await db.password_reset_tokens.create({
        data: {
          user_id: user.id,
          token_hash,
          expires_at: new Date(Date.now() + 900000),
        },
      });
      try {
        const response = await deliver(endpoint, {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(8000),
          headers: {
            Authorization: "Bearer " + key,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from,
            to: [address],
            subject: "Redefina sua senha Reworker",
            text:
              "Use este link em até 15 minutos. Se não solicitou, ignore. " +
              origin +
              "/recuperar-senha#" +
              token,
          }),
        });
        if (!response.ok) throw Error();
      } catch {
        await db.password_reset_tokens.updateMany({
          where: { token_hash },
          data: { used_at: new Date() },
        });
        throw Error();
      }
    }
    void enqueue().catch(() =>
      console.warn("Falha no processamento de recuperação de senha"),
    );
    res
      .status(202)
      .json({
        message:
          "Solicitação recebida. Se houver uma conta ativa, confira seu e-mail.",
      });
  });
  api.post("/auth/reset", async (req, res) => {
    const { token, password } = z
      .strictObject({
        token: z.string().regex(/^[a-f0-9]{64}$/),
        password: registrationFields.shape.password,
      })
      .parse(req.body);
    const token_hash = digest(token);
    const changed = await db.$transaction(async (tx) => {
      const row = await tx.password_reset_tokens.findUnique({
        where: { token_hash },
      });
      if (!row || row.used_at || row.expires_at <= new Date()) return false;
      const user_id = row.user_id;
      await tx.$queryRaw`select id from users where id=${user_id}::uuid for update`;
      const used_at = new Date();
      const result = await tx.password_reset_tokens.updateMany({
        where: {
          token_hash,
          used_at: null,
          expires_at: { gt: used_at },
          users: { is_active: true },
        },
        data: { used_at },
      });
      if (!result.count) return false;
      await tx.users.update({
        where: { id: user_id },
        data: { password_hash: await bcrypt.hash(password, 12) },
      });
      await tx.password_reset_tokens.updateMany({
        where: { user_id, used_at: null },
        data: { used_at },
      });
      await tx.refresh_tokens.updateMany({
        where: { user_id, revoked_at: null },
        data: { revoked_at: used_at },
      });
      return true;
    });
    if (!changed)
      return res.status(400).json({ message: "Link inválido ou expirado." });
    res.status(204).end();
  });
}
