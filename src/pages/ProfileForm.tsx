import { useState } from "react";
import { Card, Input } from "../components/ui";
import { useAccount } from "../layouts/MainLayout";
import { authService } from "../services/authService";

export function ProfileForm() {
  const { user, setUser } = useAccount();
  const pro = user.professional_profiles;
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Card>
      <h3>Meu perfil · {pro ? "Profissional" : "Cliente"}</h3>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          setBusy(true);
          setMessage("");
          try {
            setUser(
              await authService.update({
                ...Object.fromEntries(data),
              }),
            );
            setMessage("Perfil atualizado.");
          } catch (e) {
            setMessage(e instanceof Error ? e.message : "Erro ao salvar.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <Input
          label="Nome"
          name="name"
          defaultValue={user.name}
          required
          minLength={2}
        />
        <Input label="E-mail" value={user.email} readOnly />
        <Input
          label="Telefone"
          type="tel"
          name="phone"
          defaultValue={user.phone}
          required
        />
        <p role="status">{message}</p>
        <button disabled={busy}>Salvar perfil</button>
      </form>
    </Card>
  );
}
