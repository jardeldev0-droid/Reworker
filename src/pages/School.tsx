import { useEffect, useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { Card } from "../components/ui";
import { money, profiles, person, clean } from "../services/demoDirectory";
import {
  useSchool,
  day,
  stamp,
  stages,
  record,
  thread,
  save,
  type Order,
  type Thread,
} from "../services/schoolStore";
import { Portrait } from "./SchoolDirectory";
import "./school.css";

function Chat() {
  const { threads } = useSchool();
  const [params, change] = useSearchParams();
  const [q, search] = useState("");
  const [archived, show] = useState(false);
  const [draft, type] = useState("");
  const id =
    params.get("pro") ||
    threads.find((t) => !t.archived)?.pro ||
    threads[0].pro;
  const p = person(id);
  const active = threads.find((t) => t.pro === id);
  useEffect(() => {
    if (active?.unread) thread({ ...active, unread: false });
  }, [active]);
  if (!p) return <Link to="/conversas">Todas as conversas</Link>;
  const t: Thread = active ?? {
    pro: id,
    archived: false,
    unread: false,
    messages: [],
  };
  const rows = threads.filter(
    (x) =>
      x.archived === archived &&
      clean(
        [
          person(x.pro).name,
          person(x.pro).cat.name,
          ...x.messages.map((m) => m.text),
        ].join(" "),
      ).includes(clean(q)),
  );
  return (
    <>
      <h1>Conversas</h1>
      <div className="rw-chat">
        <Card>
          <input
            aria-label="Pesquisar conversas"
            placeholder="Pesquisar conversas"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          <button className="secondary" onClick={() => show(!archived)}>
            {archived ? "Ver ativas" : "Arquivadas"}
          </button>
          {rows.map((x) => (
            <button
              className="rw-contact secondary"
              data-thread={x.pro}
              aria-pressed={x.pro === id}
              key={x.pro}
              onClick={() => {
                change({ pro: x.pro });
                type("");
              }}
            >
              <Portrait p={person(x.pro)} />
              <span>
                {person(x.pro).name}
                {x.unread ? " • Não lida" : ""}
                <small>{stamp(x.messages.at(-1)!.time)}</small>
              </span>
            </button>
          ))}
          {!rows.length && <p>Não há conversas nesta seleção.</p>}
        </Card>
        <Card>
          <div className="rw-row">
            <Portrait p={p} />
            <Link to={"/profissionais/" + id}>{p.name} · Ver perfil</Link>
            {active && (
              <button
                className="secondary"
                onClick={() => {
                  thread({ ...t, archived: !t.archived });
                  show(!t.archived);
                }}
              >
                {t.archived ? "Desarquivar" : "Arquivar"}
              </button>
            )}
          </div>
          <div
            className="rw-messages"
            role="log"
            ref={(el) => {
              if (el) el.scrollTop = el.scrollHeight;
            }}
          >
            {t.messages.map((m, i) => (
              <div key={i} className={m.mine ? "mine" : ""}>
                {m.text}
                <small>
                  {stamp(m.time)}
                  {m.mine ? " · Lida" : ""}
                </small>
              </div>
            ))}
            {!t.messages.length && (
              <p>
                Converse com {p.name} sobre {p.services[0].name.toLowerCase()}.
              </p>
            )}
          </div>
          <form
            className="rw-row"
            onSubmit={(e) => {
              e.preventDefault();
              const text = draft.trim();
              if (!text) return;
              const topic = clean(text);
              const answer = /valor|quanto|preco|custa|orcamento/.test(topic)
                ? "Para " +
                  p.services[0].name.toLowerCase() +
                  ", o valor começa em " +
                  money(p.price) +
                  "."
                : /quando|hora|dia|agenda/.test(topic)
                  ? "Atendo das " +
                    p.start +
                    "h às 17h. Pode escolher a data na solicitação."
                  : /obrigad/.test(topic)
                    ? "Por nada! Até breve."
                    : /bom dia|oi|ola/.test(topic)
                      ? "Olá! Como posso ajudar com " +
                        p.cat.name.toLowerCase() +
                        "?"
                      : "Entendi. Você prefere " +
                        p.services[0].name.toLowerCase() +
                        " ou " +
                        p.services[1].name.toLowerCase() +
                        "?";
              const time = Date.now();
              thread(
                {
                  ...t,
                  archived: false,
                  messages: [
                    ...t.messages,
                    { mine: true, time, text },
                    { mine: false, time, text: answer },
                  ],
                },
                true,
              );
              type("");
              show(false);
              search("");
              change({ pro: id });
            }}
          >
            <input
              aria-label="Mensagem"
              placeholder="Escreva uma mensagem"
              maxLength={600}
              value={draft}
              onChange={(e) => type(e.target.value)}
            />
            <button disabled={!draft.trim()}>Enviar</button>
          </form>
          <Link to={"/solicitar-servico/" + id}>Solicitar serviço</Link>
        </Card>
      </div>
    </>
  );
}
function Create() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [pro, set] = useState(id && person(id) ? id : profiles[0].id);
  const [query] = useSearchParams();
  const [index, select] = useState(() =>
    Math.max(
      0,
      person(pro).services.findIndex((s) => s.name === query.get("service")),
    ),
  );
  const p = person(pro),
    s = p.services[index];
  return (
    <Card>
      <h1>Solicitar serviço</h1>
      <form
        className="rw-form"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget),
            created = Date.now(),
            date =
              Date.parse(String(data.get("date"))) || created + 3 * 86400000;
          const key = "rw-" + created;
          record(
            {
              id: key,
              pro,
              title: s.name,
              estimated: s.price,
              quote: s.price,
              date,
              note: String(data.get("note")).trim(),
              created,
              log: [],
              rating: 0,
              stage: 0,
            },
            0,
          );
          navigate("/solicitacoes/" + key);
        }}
      >
        <label>
          Profissional
          <select
            value={pro}
            onChange={(e) => {
              set(e.target.value);
              select(0);
            }}
          >
            {profiles.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} · {x.cat.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Serviço
          <select
            value={index}
            onChange={(e) => select(Number(e.target.value))}
          >
            {p.services.map((x, i) => (
              <option key={i} value={i}>
                {x.name} · {money(x.price)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Data sugerida
          <input
            name="date"
            type="datetime-local"
            min={day(Date.now() + 86400000) + "T00:00"}
          />
        </label>
        <label>
          Observações
          <textarea
            placeholder="Detalhes do serviço, sem dados pessoais"
            name="note"
            maxLength={400}
          />
        </label>
        <button>Criar solicitação</button>
      </form>
    </Card>
  );
}
const next = [
  "Aceitar solicitação",
  "Enviar orçamento",
  "Aprovar orçamento",
  "Agendar",
  "Iniciar atendimento",
  "Finalizar serviço",
  "Confirmar conclusão",
];
function Detail({ o }: { o: Order }) {
  const { orders } = useSchool();
  const [date, set] = useState("");
  const p = person(o.pro),
    n = o.stage,
    time = Date.parse(date);
  const conflict = orders.some(
    (x) => x.id !== o.id && x.stage === 4 && Math.abs(x.date - time) < 3600000,
  );
  const valid = time > Date.now() && !conflict && time !== o.date;
  return (
    <>
      <h1>{o.title}</h1>
      <div className="rw-grid">
        <Card>
          <div className="rw-row">
            <Portrait p={p} />
            <Link to={"/profissionais/" + p.id}>{p.name}</Link>
            <Link to={"/conversas?pro=" + p.id}>Conversar</Link>
          </div>
          <h2 role="status">{stages[n]}</h2>
          <p>
            {o.id} · {p.cat.name} · Criada em {stamp(o.created)}
          </p>
          <p>{o.note || p.services.find((s) => s.name === o.title)?.name}</p>
          <p>Data prevista · {stamp(o.date)}</p>
          <p>Estimativa · {money(o.estimated)}</p>
          {n >= 2 && n < 8 && <h3>Orçamento · {money(o.quote)}</h3>}
          {(n === 3 || n === 4) && (
            <label>
              Data e hora local
              <input
                type="datetime-local"
                aria-label="Data e hora local"
                value={date}
                onChange={(e) => set(e.target.value)}
              />
              {date && !valid && (
                <small>
                  {conflict
                    ? "Horário ocupado."
                    : "Escolha um novo horário futuro."}
                </small>
              )}
            </label>
          )}
          <div className="rw-row">
            {n < 7 && (
              <button
                disabled={n === 3 && !valid}
                onClick={() => {
                  record(o, n + 1, n === 3 ? time : o.date);
                  set("");
                }}
              >
                {next[n]}
              </button>
            )}
            {n === 4 && (
              <button
                disabled={!valid}
                onClick={() => {
                  record(o, 4, time, "Atendimento reagendado");
                  set("");
                }}
              >
                Reagendar
              </button>
            )}
            {n === 0 && (
              <>
                <button className="secondary" onClick={() => record(o, 9)}>
                  Recusar
                </button>
                <button className="secondary" onClick={() => record(o, 10)}>
                  Expirar
                </button>
              </>
            )}
            {n === 2 && (
              <button
                className="secondary"
                onClick={() => record(o, 1, o.date, "Orçamento recusado")}
              >
                Recusar orçamento
              </button>
            )}
            {n < 5 && (
              <button className="secondary" onClick={() => record(o, 8)}>
                Cancelar solicitação
              </button>
            )}
            {n >= 7 && (
              <Link
                to={
                  "/solicitar-servico/" +
                  o.pro +
                  "?service=" +
                  encodeURIComponent(o.title)
                }
              >
                Solicitar novamente
              </Link>
            )}
          </div>
          {n === 7 && (
            <label>
              Avaliação
              <select
                value={o.rating}
                onChange={(e) =>
                  record(
                    { ...o, rating: Number(e.target.value) },
                    7,
                    o.date,
                    "Avaliação registrada",
                  )
                }
              >
                <option disabled value={0}>
                  Avaliar
                </option>
                {[5, 4, 3, 2, 1].map((r) => (
                  <option key={r} value={r}>
                    {r} estrelas
                  </option>
                ))}
              </select>
            </label>
          )}
        </Card>
        <Card>
          <h2>Histórico da solicitação</h2>
          {o.log.map((item, i) => (
            <div key={i} className="rw-line">
              {item.text}
              <small>{stamp(item.time)}</small>
            </div>
          ))}
        </Card>
      </div>
    </>
  );
}
function Activity() {
  const { orders } = useSchool(),
    { pathname } = useLocation(),
    { id } = useParams();
  const [view, choose] = useState("Todos");
  const [ref, set] = useState(day(Date.now()));
  const [from, start] = useState(""),
    [to, end] = useState("");
  if (id) {
    const o = orders.find((x) => x.id === id);
    return o ? (
      <Detail key={id} o={o} />
    ) : (
      <Link to="/solicitacoes">Ver solicitações</Link>
    );
  }
  const agenda = pathname === "/agenda",
    history = pathname === "/historico";
  const monday = new Date(ref + "T12:00");
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const first = day(monday.getTime());
  monday.setDate(monday.getDate() + 6);
  const last = day(monday.getTime());
  const rows = orders
    .filter((o) => {
      const d = day(o.date);
      if (history)
        return o.stage >= 7 && (!from || d >= from) && (!to || d <= to);
      if (!agenda) return true;
      if (o.stage < 4 || o.stage > 8) return false;
      switch (view) {
        case "Dia":
          return d === ref;
        case "Semana":
          return d >= first && d <= last;
        case "Mês":
          return d.startsWith(ref.slice(0, 7));
        case "Hoje":
          return d === day(Date.now());
        case "Próximos":
          return o.stage === 4 && o.date >= Date.now();
        case "Concluídos":
          return o.stage === 7;
        case "Cancelados":
          return o.stage === 8;
        default:
          return true;
      }
    })
    .sort((a, b) =>
      agenda
        ? a.date - b.date
        : history
          ? b.date - a.date
          : b.created - a.created,
    );
  return (
    <>
      <div className="rw-row">
        <h1>{agenda ? "Agenda" : history ? "Histórico" : "Solicitações"}</h1>
        <Link className="button" to="/solicitar-servico">
          Nova solicitação
        </Link>
      </div>
      {agenda && (
        <div className="rw-row">
          {[
            "Todos",
            "Hoje",
            "Próximos",
            "Dia",
            "Semana",
            "Mês",
            "Concluídos",
            "Cancelados",
          ].map((v) => (
            <button
              key={v}
              className={v === view ? "" : "secondary"}
              onClick={() => choose(v)}
            >
              {v}
            </button>
          ))}
          {["Dia", "Semana", "Mês"].includes(view) && (
            <input
              aria-label="Data de referência"
              type="date"
              value={ref}
              onChange={(e) => {
                if (e.target.value) set(e.target.value);
              }}
            />
          )}
        </div>
      )}
      {history && (
        <div className="rw-row">
          <label>
            De
            <input
              type="date"
              value={from}
              onChange={(e) => start(e.target.value)}
            />
          </label>
          <label>
            Até
            <input
              type="date"
              value={to}
              onChange={(e) => end(e.target.value)}
            />
          </label>
        </div>
      )}
      {!rows.length && (
        <p>Nenhum atendimento neste período. Escolha outra data.</p>
      )}
      <div className="rw-grid">
        {rows.map((o) => (
          <Card key={o.id}>
            <div className="rw-row">
              <Portrait p={person(o.pro)} />
              <strong>{person(o.pro).name}</strong>
            </div>
            <small>
              {stamp(o.date)} · {person(o.pro).cat.name}
            </small>
            <h3>{o.title}</h3>
            <p>
              {stages[o.stage]} · {money(o.stage >= 2 ? o.quote : o.estimated)}
            </p>
            {history && (
              <p>
                {o.note} · {o.rating ? "★ " + o.rating : "Sem avaliação"}
              </p>
            )}
            <div className="rw-row">
              <Link to={"/solicitacoes/" + o.id}>Ver detalhes</Link>
              {history && (
                <Link
                  to={
                    "/solicitar-servico/" +
                    o.pro +
                    "?service=" +
                    encodeURIComponent(o.title)
                  }
                >
                  Solicitar novamente
                </Link>
              )}
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
function Notices() {
  const { notices } = useSchool();
  const read = (i?: number) =>
    save({
      notices: notices.map((x, j) =>
        i === undefined || i === j ? { ...x, read: true } : x,
      ),
    });
  return (
    <Card>
      <div className="rw-row">
        <h1>Notificações</h1>
        <button onClick={() => read()} disabled={notices.every((n) => n.read)}>
          Marcar todas como lidas
        </button>
      </div>
      {notices.map((n, i) => (
        <div className="rw-line" key={i}>
          <Link to={n.url} onClick={() => read(i)}>
            {n.text}
          </Link>
          <small>{stamp(n.time)}</small>
          {!n.read && (
            <button className="secondary" onClick={() => read(i)}>
              Marcar como lida
            </button>
          )}
        </div>
      ))}
    </Card>
  );
}
export function School() {
  const { pathname } = useLocation();
  return (
    <>
      <nav className="rw-row">
        {[
          ["solicitacoes", "Solicitações"],
          ["agenda", "Agenda"],
          ["historico", "Histórico"],
          ["conversas", "Conversas"],
          ["notificacoes", "Notificações"],
        ].map(([url, label]) => (
          <Link key={url} to={"/" + url}>
            {label}
          </Link>
        ))}
      </nav>
      {pathname === "/notificacoes" ? (
        <Notices />
      ) : pathname === "/conversas" ? (
        <Chat />
      ) : pathname.startsWith("/solicitar-servico") ? (
        <Create />
      ) : (
        <Activity key={pathname} />
      )}
    </>
  );
}
