import { useState } from "react";
import { Card, Input } from "../components/ui";
import { useAccount } from "../layouts/MainLayout";
import { authService } from "../services/authService";

export function ProfileForm() {
  const { user, categories, setUser } = useAccount();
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
                ...(pro && { categories: data.getAll("categories") }),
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
        {pro && (
          <>
            <Input
              label="Apresentação pública"
              name="bio"
              defaultValue={pro.bio ?? ""}
              maxLength={1500}
            />
            <label className="field">
              Disponibilidade
              <select
                name="availability"
                defaultValue={pro.availability_status}
              >
                <option value="AVAILABLE">Disponível</option>
                <option value="BUSY">Ocupado</option>
                <option value="OFFLINE">Offline</option>
              </select>
            </label>
            <h3>Serviços oferecidos</h3>
            <small>
              Marque pelo menos uma categoria para aparecer no catálogo.
            </small>
            {categories.map((c) => (
              <label key={c.id} className="checkrow">
                {c.name}
                <input
                  type="checkbox"
                  name="categories"
                  value={c.id}
                  defaultChecked={pro.professional_services.some(
                    (s) => s.category_id === c.id,
                  )}
                />
              </label>
            ))}
          </>
        )}
        <p role="status">{message}</p>
        <button disabled={busy}>Salvar perfil</button>
      </form>
    </Card>
  );
}
