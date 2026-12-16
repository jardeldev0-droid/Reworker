import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../services/api";
import { Input, Button } from "../components/ui";
export function Recovery() {
  const token = location.hash.slice(1);
  const [message, show] = useState("");
  const [busy, set] = useState(false);
  const [done, finish] = useState(false);
  return (
    <div className="login-content">
      <h2>{token ? "Redefinir senha" : "Recuperar senha"}</h2>
      {!done && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            set(true);
            try {
              if (token) {
                const password = form.get("password");
                if (password !== form.get("confirm"))
                  throw Error("As senhas precisam ser iguais.");
                await api("/auth/reset", "POST", { token, password });
                show("Senha alterada. Entre novamente.");
              } else {
                const result = await api<{ message: string }>(
                  "/auth/recover",
                  "POST",
                  { email: form.get("email") },
                );
                show(result.message);
              }
              finish(true);
            } catch (error) {
              show((error as Error).message);
            } finally {
              set(false);
            }
          }}
        >
          {token ? (
            <>
              <Input
                name="password"
                label="Nova senha (mínimo de 8 caracteres)"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
              />
              <Input
                name="confirm"
                label="Confirme a senha"
                type="password"
                autoComplete="new-password"
                required
              />
            </>
          ) : (
            <Input name="email" type="email" label="E-mail" required />
          )}
          <Button disabled={busy}>
            {token ? "Salvar senha" : "Solicitar link"}
          </Button>
        </form>
      )}
      <p role="status">{message}</p>
      <Link to="/login">Voltar ao login</Link>
    </div>
  );
}
