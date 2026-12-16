import { restore } from "../services/schoolStore";
import { Privacy } from "./Privacy";
import { demo } from "../services/demo";
import { Link } from "react-router-dom";
import { useAccount } from "../layouts/MainLayout";
import { usePreferences } from "../hooks/usePreferences";
import { ProfileForm } from "./ProfileForm";
import { Card } from "../components/ui";
export function Settings() {
  const { user } = useAccount();
  const { value, set } = usePreferences();
  return (
    <>
      <h1>Configurações</h1>
      <p className="muted">Gerencie sua experiência</p>
      <div className="settingsgrid">
        <div>
          <Card>
            <h3>Aparência</h3>
            <div className="tabs">
              {(["light", "dark", "system"] as const).map((t, i) => (
                <button
                  key={t}
                  className={value.theme === t ? "" : "secondary"}
                  onClick={() => set({ ...value, theme: t })}
                >
                  {["Claro", "Escuro", "Sistema"][i]}
                </button>
              ))}
            </div>
          </Card>
          {user.role === "PROFESSIONAL" ? (
            <Card>
              <Link to="/notificacoes">Preferências de notificações</Link>
            </Card>
          ) : (
            <Card>
              <h3>Preferências de notificações</h3>
              {[
                "Profissional a caminho",
                "Serviços disponíveis",
                "Mensagens",
                "Solicitações aceitas",
                "Solicitações canceladas",
              ].map((n, i) => (
                <label className="checkrow" key={n}>
                  {n}
                  <input
                    type="checkbox"
                    checked={value.notifications[i]}
                    onChange={(e) =>
                      set({
                        ...value,
                        notifications: value.notifications.map((v, j) =>
                          i === j ? e.target.checked : v,
                        ),
                      })
                    }
                  />
                </label>
              ))}
            </Card>
          )}
        </div>
        {demo && (
          <Card>
            <h3>Dados da sessão</h3>
            <p>
              Apague as alterações e recupere a agenda, as mensagens e as
              preferências iniciais.
            </p>
            <button onClick={restore}>Restaurar demonstração</button>
          </Card>
        )}
        {!demo && (
          <div>
            <ProfileForm />
            <Privacy />
          </div>
        )}
      </div>
    </>
  );
}
