import { useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { Card, Button } from "../components/ui";
import { profiles } from "../services/demo";

const actions: Record<string, Record<string, string>> = {
  Solicitado: {
    "Aceitar solicitação": "Aceito",
    Recusar: "Recusado",
    Expirar: "Expirado",
  },
  Aceito: { "Enviar orçamento": "Orçamento recebido" },
  "Orçamento recebido": {
    "Aprovar orçamento": "Aprovado",
    Recusar: "Recusado",
  },
  Aprovado: { Agendar: "Agendado" },
  Agendado: { Reagendar: "Agendado", "Iniciar atendimento": "Em andamento" },
  "Em andamento": { "Finalizar serviço": "Aguardando confirmação" },
  "Aguardando confirmação": { "Confirmar conclusão": "Concluído" },
};
const initial = {
  index: 0,
  status: "Orçamento recebido",
  date: "",
  history: ["Ana Luz · Instalação de luminárias · Concluído"],
  events: ["Rafael Lima enviou um orçamento de R$ 150."],
  messages: ["Olá! Posso atender no próximo dia útil."],
  read: false,
};
const key = "rw.school.activity";
export function School() {
  const path = useLocation().pathname;
  const { id } = useParams();
  const [s, set] = useState<typeof initial>(
    () => JSON.parse(sessionStorage.getItem(key) || "null") ?? initial,
  );
  function save(changes: Partial<typeof initial>) {
    const next = { ...s, ...changes };
    sessionStorage.setItem(key, JSON.stringify(next));
    set(next);
  }
  const create = path.startsWith("/solicitar-servico");
  const [index, select] = useState(() =>
    Math.max(
      0,
      profiles.findIndex((p) => p.id === id),
    ),
  );
  const p = profiles[create ? index : s.index],
    service = p.professional_services[0];
  const [date, schedule] = useState("");
  const name = p.users.name;
  function transition(status: string) {
    const when = status === "Agendado" ? date : create ? "" : s.date;
    const line = [name, service.name, status, when.replace("T", " ")]
      .filter(Boolean)
      .join(" · ");
    save({
      status,
      date: when,
      index: create ? index : s.index,
      read: false,
      events: [line, ...s.events],
      history: actions[status] ? s.history : [line, ...s.history],
      ...(create
        ? { messages: ["Recebi sua solicitação. Vamos combinar o serviço?"] }
        : {}),
    });
  }
  const list = (items: string[]) =>
    items.map((item, i) => <p key={i}>{item}</p>);
  return (
    <section className="school-panel">
      <nav>
        {[
          ["solicitacoes", "Solicitações"],
          ["agenda", "Agenda"],
          ["historico", "Histórico"],
          ["conversas", "Conversas"],
          ["notificacoes", s.read ? "Notificações" : "Notificações •"],
        ].map(([url, label]) => (
          <Link key={url} to={"/" + url}>
            {label}
          </Link>
        ))}
      </nav>
      <Card>
        {path === "/historico" ? (
          <>
            <h2>Histórico</h2>
            {list(s.history)}
          </>
        ) : path === "/notificacoes" ? (
          <>
            <h2>Notificações</h2>
            {list(s.events)}
            {!s.read && (
              <Button onClick={() => save({ read: true })}>
                Marcar como lidas
              </Button>
            )}
          </>
        ) : path === "/conversas" ? (
          <>
            <h2>Conversa com {name}</h2>
            {list(s.messages)}
            {["Pode confirmar o horário?", "Obrigado!"].map((text) => (
              <Button
                key={text}
                onClick={() =>
                  save({
                    messages: [
                      ...s.messages,
                      "Você · " + text,
                      name + " · Combinado!",
                    ],
                    events: ["Nova mensagem de " + name, ...s.events],
                    read: false,
                  })
                }
              >
                {text}
              </Button>
            ))}
          </>
        ) : (
          <>
            <h2>
              {create
                ? "Solicitar serviço"
                : path === "/agenda"
                  ? "Agenda"
                  : "Solicitações"}
            </h2>
            {create && (
              <select
                aria-label="Profissional"
                value={index}
                onChange={(e) => select(Number(e.target.value))}
              >
                {profiles.map((q, i) => (
                  <option key={q.id} value={i}>
                    {q.users.name}
                  </option>
                ))}
              </select>
            )}
            <h3>
              {service.name} · {name}
            </h3>
            <p>Orçamento simulado de R$ {service.base_price}</p>
            {create ? (
              <>
                <p>Uma nova simulação substitui a solicitação em andamento.</p>
                <Link
                  className="button"
                  to="/solicitacoes"
                  onClick={() => transition("Solicitado")}
                >
                  Simular solicitação
                </Link>
              </>
            ) : (
              <>
                <p role="status">
                  {s.status} {s.date.replace("T", " ")}
                </p>
                {["Agendado", "Aprovado"].includes(s.status) && (
                  <label>
                    Data e hora local{" "}
                    <input
                      type="datetime-local"
                      value={date}
                      onChange={(e) => schedule(e.target.value)}
                    />
                  </label>
                )}
                <p>Simule as etapas do cliente e do profissional.</p>
                {Object.entries(actions[s.status] || {}).map(
                  ([label, target]) => (
                    <Button
                      key={label}
                      disabled={
                        target === "Agendado" &&
                        !(Date.parse(date) > Date.now())
                      }
                      onClick={() => transition(target)}
                    >
                      {label}
                    </Button>
                  ),
                )}
                {actions[s.status] && (
                  <Button
                    className="secondary"
                    onClick={() => transition("Cancelado")}
                  >
                    Cancelar solicitação
                  </Button>
                )}
                <Link to="/solicitar-servico">Nova simulação</Link>
              </>
            )}
          </>
        )}
      </Card>
    </section>
  );
}
