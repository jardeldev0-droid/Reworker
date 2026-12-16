import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  Link,
  Navigate,
  useNavigate,
  useLocation,
  useParams,
} from "react-router-dom";
import { useResource, useRealtime } from "../components/chat/Communication";
import { useAccount } from "../layouts/MainLayout";
import { RecentRequest } from "../components/RecentRequest";
import {
  requestService,
  labels,
  stamp,
  type Options,
  type Results,
} from "../services/requestService";
import { RequestDetails } from "./RequestDetails";
import type { BookingSummary } from "./professional/model";
import "./requests.css";

export function Requests() {
  const { user } = useAccount();
  const pro = user.role === "PROFESSIONAL";
  const { pathname } = useLocation();
  const { id } = useParams();
  const { bookingsEnabled, accessError, loading } = useRealtime();
  if (pro !== pathname.startsWith("/professional/"))
    return <Navigate replace to="/dashboard" />;
  if (pathname === "/agenda" && bookingsEnabled) return <ClientAgenda />;
  if (!bookingsEnabled)
    return (
      <p role="status">
        {accessError ||
          (loading
            ? "Carregando…"
            : "Contratações disponíveis apenas para contas de teste autorizadas.")}
      </p>
    );
  const view =
    pathname.endsWith("history") || pathname === "/historico"
      ? "history"
      : "all";
  return (
    <section className="rwRequests" key={pathname}>
      {pathname.startsWith("/solicitar-servico") ? (
        <ServiceRequestForm initial={id} />
      ) : id ? (
        <RequestDetails id={id} />
      ) : (
        <>
          <h1>
            {
              {
                history: "Histórico de contratações",
                all: pro ? "Solicitações recebidas" : "Minhas solicitações",
              }[view]
            }
          </h1>
          <div className="tabs">
            {!pro && (
              <Link className="button" to="/solicitar-servico">
                Solicitar serviço
              </Link>
            )}
            <Link to={pro ? "/professional/requests" : "/solicitacoes"}>
              Solicitações
            </Link>
            <Link to={pro ? "/professional/calendar" : "/agenda"}>Agenda</Link>
            <Link to={pro ? "/professional/history" : "/historico"}>
              Histórico
            </Link>
          </div>
          <RequestList view={view} />
        </>
      )}
    </section>
  );
}
export function RequestList({
  view = "recent",
  day,
}: {
  view?: string;
  day?: string;
}) {
  const pro = useAccount().user.role === "PROFESSIONAL";
  const base = pro ? "/professional/requests" : "/solicitacoes";
  const { version, bookingsEnabled, loading, accessError } = useRealtime();
  const [page, setPage] = useState(1);
  const [q, search] = useState("");
  const [status, select] = useState("");
  const [order, sort] = useState("desc");
  const recent = view === "recent";

  const params = new URLSearchParams({
    view,
    q,
    status,
    page: String(page),
    ...(day ? { day } : {}),
    order,
  });
  const { data, error } = useResource<Results>(
    !recent || bookingsEnabled ? "/requests?" + params : "",
    version,
  );
  if (recent && !bookingsEnabled)
    return (
      <small>
        {accessError ||
          (!loading ? "Contratações em homologação." : "Carregando…")}
      </small>
    );
  const choices =
    view === "history"
      ? ["COMPLETED", "CANCELLED", "REJECTED", "EXPIRED"]
      : view === "agenda"
        ? [
            "SCHEDULED",
            "IN_PROGRESS",
            "AWAITING_CONFIRMATION",
            "COMPLETED",
            "CANCELLED",
          ]
        : Object.keys(labels).slice(0, 11);
  return (
    <div className="rwRequests">
      {recent && data?.overview && !pro && (
        <div>
          <p>
            {data.overview.pending} pendentes · {data.overview.quotes}{" "}
            orçamentos recebidos · {data.overview.running} em andamento
          </p>
          {data.overview.upcoming && (
            <p>
              <Link to="/agenda">
                Próximo atendimento · {stamp(data.overview.upcoming)}
              </Link>
            </p>
          )}
          <div className="tabs">
            <Link to="/solicitar-servico">Solicitar serviço</Link>
            <Link to="/historico">Histórico</Link>
          </div>
        </div>
      )}
      <div className="rwFields">
        {!recent && (
          <input
            type="search"
            aria-label="Buscar solicitações"
            placeholder="Buscar serviço ou participante"
            maxLength={100}
            value={q}
            onChange={(e) => {
              search(e.target.value);
              setPage(1);
            }}
          />
        )}
        <select
          aria-label="Filtrar situação"
          value={status}
          onChange={(e) => {
            select(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Todas as situações</option>
          {choices.map((x) => (
            <option value={x} key={x}>
              {labels[x]}
            </option>
          ))}
        </select>
        {!recent && view !== "agenda" && (
          <select
            aria-label="Ordenação"
            value={order}
            onChange={(e) => {
              sort(e.target.value);
              setPage(1);
            }}
          >
            <option value="desc">Mais recentes</option>
            <option value="asc">Mais antigas</option>
          </select>
        )}
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : !data ? (
        <p>Carregando…</p>
      ) : !data.rows.length ? (
        <p>Nenhum serviço encontrado.</p>
      ) : (
        <div className="recent-requests">
          {data.rows.slice(0, recent ? 4 : 12).map((r) => (
            <RecentRequest key={r.id} base={base} request={r} />
          ))}
        </div>
      )}
      {recent ? (
        <Link to={base}>Ver todas as solicitações</Link>
      ) : (
        <div className="tabs">
          {page > 1 && (
            <button onClick={() => setPage(page - 1)}>Anterior</button>
          )}
          {data?.more && (
            <button onClick={() => setPage(page + 1)}>Próxima</button>
          )}
        </div>
      )}
    </div>
  );
}
function ServiceRequestForm({ initial }: { initial?: string }) {
  const { data, error } = useResource<Options>("/requests/options", 0);
  const [profile, choose] = useState(initial || "");
  const [review, set] = useState<Record<string, string>>();
  const [key] = useState(() => crypto.randomUUID());
  const [photos, pick] = useState<File[]>([]);
  const [busy, block] = useState(false);
  const [failure, fail] = useState("");
  const go = useNavigate();
  if (!data) return <p>{error || "Carregando…"}</p>;
  if (!data.services.length || !data.addresses.length)
    return (
      <p>
        {!data.services.length
          ? "Nenhum serviço de teste disponível."
          : "É necessário um endereço de teste cadastrado e georreferenciado."}
      </p>
    );
  const services = data.services.filter((s) => s.profile === profile);
  const address = data.addresses.find((a) => a.id === review?.addressId);
  const service = services.find((s) => s.id === review?.serviceId);
  function prepare(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (photos.length > 5 || photos.some((f) => f.size > 5242880))
      return fail("Escolha até cinco imagens de até 5 MB cada.");
    fail("");
    set(
      Object.fromEntries(
        [...new FormData(e.currentTarget)].filter(([, v]) => v),
      ) as Record<string, string>,
    );
  }
  async function send() {
    block(true);
    try {
      const { id } = await requestService.create({ ...review, key });
      let message = "Solicitação enviada.";
      try {
        for (const file of photos) await requestService.attach(id, file);
      } catch (e) {
        message +=
          " " + (e as Error).message + " Confira os anexos antes de reenviar.";
      }
      go("/solicitacoes/" + id, { replace: true, state: { message } });
    } catch (e) {
      fail((e as Error).message);
      block(false);
    }
  }
  return (
    <div className="card">
      <h1>Solicitar serviço</h1>
      <p>
        Ambiente de teste. Use apenas dados fictícios e imagens autorizadas. Não
        inclua documentos nem endereços na descrição.
      </p>
      <form hidden={!!review} onSubmit={prepare}>
        <label>
          Profissional
          <select
            required
            name="profileId"
            value={profile}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">Selecione</option>
            {[
              ...new Map(
                data.services.map((s) => [s.profile, s.display_name]),
              ).entries(),
            ].map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Serviço
          <select required name="serviceId" key={profile}>
            <option value="">Selecione</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · {s.description}
              </option>
            ))}
          </select>
        </label>
        <label>
          Título
          <input required name="title" minLength={3} maxLength={100} />
        </label>
        <label>
          Descrição
          <textarea
            name="description"
            required
            minLength={5}
            maxLength={2000}
          />
        </label>
        <label>
          Endereço
          <select name="addressId" required>
            {data.addresses.map((a) => (
              <option key={a.id} value={a.id}>
                {a.street}, {a.number} · {a.city} / {a.state}
              </option>
            ))}
          </select>
        </label>
        <div className="rwFields">
          <label>
            Data preferida
            <input type="date" name="day" />
          </label>
          <label>
            Período
            <select name="period">
              <option value="">Sem preferência</option>
              <option>Manhã</option>
              <option>Tarde</option>
              <option>Noite</option>
            </select>
          </label>
        </div>
        <label>
          Fotos opcionais
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={(e) => pick(Array.from(e.target.files || []))}
          />
        </label>
        <button>Revisar solicitação</button>
      </form>
      {review && (
        <>
          <h2>{review.title}</h2>
          <p>
            {service?.display_name} · {service?.name} · {service?.description}
          </p>
          <p>{review.description}</p>
          <p>
            {address?.street}, {address?.number} · {address?.city}
          </p>
          <p>
            {review.day} {review.period} · {photos.length} foto(s)
          </p>
          <p>A preferência não reserva horário.</p>
          <div className="tabs">
            <button disabled={busy} onClick={send}>
              Confirmar solicitação
            </button>
            <button
              disabled={busy}
              className="secondary"
              onClick={() => set(undefined)}
            >
              Editar
            </button>
          </div>
        </>
      )}
      {failure && <p role="alert">{failure}</p>}
    </div>
  );
}
const metrics: Record<string, string> = {
  received: "Recebidas",
  pending: "Pendentes",
  accepted: "Aceitas",
  rejected: "Recusadas",
  sent: "Propostas enviadas",
  waiting: "Aguardando resposta",
  approved: "Aprovadas",
  scheduled: "Agendados",
  running: "Em andamento",
  completed: "Concluídos",
  cancelled: "Cancelados",
  acceptance: "Aceitação",
  approval: "Aprovação",
  completion: "Conclusão",
};
export function ProfessionalMetrics() {
  const [days, set] = useState("30");
  const { version } = useRealtime();
  const { data, error } = useResource<BookingSummary>(
    "/professionals/me/statistics?days=" + days,
    version,
  );
  return (
    <div className="rwRequests">
      <label>
        Solicitações recebidas no período
        <select value={days} onChange={(e) => set(e.target.value)}>
          {[1, 7, 30, 90].map((n) => (
            <option key={n} value={n}>
              {n === 1 ? "Hoje" : "Últimos " + n + " dias"}
            </option>
          ))}
        </select>
      </label>
      {data?.bookingsEnabled ? (
        <>
          <div className="rwFields">
            {Object.entries(metrics).map(([key, label]) => (
              <div className="rwMetric" key={key}>
                <small>{label}</small>
                <strong>
                  {data.totals[key] === null
                    ? "Indisponível"
                    : String(data.totals[key]) +
                      (["acceptance", "approval", "completion"].includes(key)
                        ? "%"
                        : "")}
                </strong>
              </div>
            ))}
          </div>
          {data.appointments.slice(0, 3).map((a) => (
            <p key={a.id}>
              <Link to={"/professional/requests/" + a.requestId}>
                {stamp(a.startsAt)} · {a.title}
              </Link>
            </p>
          ))}
        </>
      ) : (
        <p>{error || "Carregando indicadores…"}</p>
      )}
      <RequestList />
    </div>
  );
}

function ClientAgenda() {
  const { bookingsEnabled, loading, accessError } = useRealtime();
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "America/Recife",
  });
  const [month, move] = useState(today.slice(0, 7));
  const [day, choose] = useState("");
  const first = new Date(month + "-01T12:00Z");
  const title = first.toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const count = new Date(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
  ).getUTCDate();
  function change(offset: number) {
    first.setUTCMonth(first.getUTCMonth() + offset);
    move(first.toISOString().slice(0, 7));
    choose("");
  }
  return (
    <section className="rwRequests rwAgendaPage" aria-label="Agenda">
      <div className="rwAgenda">
        <div className="card">
          <div className="rwMonth">
            <button
              className="secondary"
              aria-label="Mês anterior"
              onClick={() => change(-1)}
            >
              <ChevronLeft size={18} />
            </button>
            <strong aria-live="polite">{title}</strong>
            <button
              className="secondary"
              aria-label="Próximo mês"
              onClick={() => change(1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
          <div className="rwDays">
            {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((d) => (
              <small key={d}>{d}</small>
            ))}
            {Array.from({ length: count }, (_, i) => {
              const key = month + "-" + String(i + 1).padStart(2, "0");
              return (
                <button
                  key={key}
                  style={{
                    gridColumnStart:
                      i === 0 ? first.getUTCDay() + 1 : undefined,
                  }}
                  aria-label={key.split("-").reverse().join("/")}
                  aria-current={key === today ? "date" : undefined}
                  aria-pressed={day === key}
                  onClick={() => choose(day === key ? "" : key)}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
          <div className="tabs">
            <button
              className="secondary"
              onClick={() => {
                move(today.slice(0, 7));
                choose(today);
              }}
            >
              Hoje
            </button>
            {day && (
              <button className="secondary" onClick={() => choose("")}>
                Todas as datas
              </button>
            )}
          </div>
          <small>Horário de Recife</small>
        </div>
        <div className="card">
          <h2>
            {day
              ? "Serviços em " + day.split("-").reverse().join("/")
              : "Meus serviços"}
          </h2>
          {loading ? (
            <p role="status">Carregando…</p>
          ) : accessError ? (
            <p role="alert">{accessError}</p>
          ) : bookingsEnabled ? (
            <>
              <RequestList key={day} view="agenda" day={day} />
              <div className="tabs">
                <Link to="/solicitar-servico">Solicitar serviço</Link>
                <Link to="/historico">Histórico</Link>
              </div>
            </>
          ) : (
            <p role="status">
              As reservas ainda não estão habilitadas para esta conta.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
