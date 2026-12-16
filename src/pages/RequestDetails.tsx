import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useRealtime, useResource } from "../components/chat/Communication";
import { api } from "../services/api";
import {
  labels,
  stamp,
  money,
  requestService,
  type Detail,
  type Slot,
} from "../services/requestService";

const events: Record<string, string> = {
  create: "Solicitação enviada",
  accept: "Solicitação aceita",
  reject: "Solicitação recusada",
  quotes: "Orçamento enviado",
  "quote-accept": "Orçamento aprovado",
  "quote-reject": "Orçamento recusado",
  "quote-expire": "Orçamento expirado",
  expire: "Solicitação expirada",
  booking: "Reserva confirmada",
  reschedule: "Novo horário proposto",
  "reschedule/accept": "Reagendamento confirmado",
  "reschedule/reject": "Reagendamento recusado",
  start: "Atendimento iniciado",
  "request-completion": "Confirmação solicitada",
  "confirm-completion": "Conclusão confirmada",
  cancel: "Cancelamento",
};
const commands: Record<string, string> = {
  accept: "Aceitar solicitação",
  "quote-accept": "Aprovar orçamento",
  "quote-reject": "Recusar orçamento",
  start: "Iniciar atendimento",
  "request-completion": "Solicitar confirmação de conclusão",
  "confirm-completion": "Confirmar conclusão",
  "reschedule/accept": "Confirmar novo horário",
  "reschedule/reject": "Recusar novo horário",
};
type Run = (action: string, body?: unknown) => Promise<void>;
export function RequestDetails({ id }: { id: string }) {
  const { version } = useRealtime();
  const [revision, reload] = useState(0);
  const [busy, block] = useState(false);
  const [error, fail] = useState("");
  const [note, say] = useState<string>(useLocation().state?.message || "");
  const go = useNavigate();
  const path = "/requests/" + id;
  const resource = useResource<Detail>(path, version + revision);
  const files = useResource<{ id: string; url?: string }[]>(
    path + "/attachments",
    version + revision,
  );
  const r = resource.data;
  if (!r)
    return <p role="status">{resource.error || "Carregando contratação…"}</p>;
  const quote = r.quotes[0];
  const can = (action: string) => r.actions.includes(action);
  const base = r.role === "client" ? "/solicitacoes" : "/professional/requests";
  async function perform(task: () => Promise<unknown>, message: string) {
    block(true);
    fail("");
    say("");
    try {
      await task();
      say(message);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      reload((v) => v + 1);
      block(false);
    }
  }
  const run: Run = (action, body = {}) => {
    const destination = action.startsWith("quote-")
      ? "/quotes/" + quote.id + "/" + action.slice(6)
      : action.startsWith("reschedule")
        ? "/bookings/" + r.booking?.id + "/" + action
        : path + "/" + action;
    return perform(() => api(destination, "POST", body), events[action]);
  };
  return (
    <>
      <Link to={base}>← Solicitações</Link>
      <h1>{r.title}</h1>
      <span className="badge">{labels[r.status]}</span>
      <p>
        {r.category} · {r.professional} · Cliente {r.client}
      </p>
      <p>{r.service}</p>
      <p>{r.description}</p>
      <p>
        {r.address
          ? Object.values(r.address).filter(Boolean).join(" · ")
          : r.region}
      </p>
      {(r.day || r.period) && (
        <p>
          Preferência · {r.day?.split("-").reverse().join("/")} {r.period}
        </p>
      )}
      <p role="status">{note}</p>
      {error && <p role="alert">{error}</p>}
      <fieldset disabled={busy}>
        <button
          className="secondary"
          onClick={() =>
            perform(
              async () =>
                go(
                  "/conversas?id=" + (await requestService.conversation(id)).id,
                ),
              "",
            )
          }
        >
          Abrir conversa
        </button>
        <div className="tabs">
          {files.data?.map((f) => (
            <div key={f.id}>
              {f.url ? (
                <a href={f.url} target="_blank" rel="noreferrer">
                  <img src={f.url} alt="Foto da solicitação" width={110} />
                </a>
              ) : (
                <small>Foto indisponível</small>
              )}
              {can("cancel") &&
                r.role === "client" &&
                r.status === "PENDING" && (
                  <button
                    className="secondary"
                    onClick={() =>
                      perform(
                        () => api(path + "/attachments/" + f.id, "DELETE"),
                        "Foto removida",
                      )
                    }
                  >
                    Excluir foto
                  </button>
                )}
            </div>
          ))}
        </div>
        {files.error && <p role="alert">{files.error}</p>}
        {r.role === "client" && r.status === "PENDING" && (
          <label>
            Foto de teste aprovada · até 5 MB
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file)
                  void perform(
                    () => requestService.attach(id, file),
                    "Foto enviada",
                  );
              }}
            />
          </label>
        )}
        {r.quotes.map((q) => (
          <details className="card" key={q.id} open={q.id === quote.id}>
            <summary>
              Orçamento {q.version} · {money(q.total)} ·{" "}
              {q.status === "ACCEPTED" ? "Aprovado" : labels[q.status]}
            </summary>
            <p>{q.description}</p>
            <p>
              Mão de obra {money(q.labor)} · Materiais {money(q.materials)} ·
              Adicionais {money(q.extra)}
            </p>
            <p>
              {q.duration} min · Válido até {stamp(q.valid_until)} (Recife)
            </p>
          </details>
        ))}
        {can("quotes") && (
          <QuoteForm
            key={quote?.id || id}
            previous={quote?.id || null}
            run={run}
          />
        )}
        {r.bookings.map((b) => (
          <p key={b.id}>
            <strong>{labels[b.status]}</strong> · {stamp(b.starts_at)} até{" "}
            {stamp(b.ends_at)} (Recife)
          </p>
        ))}
        {r.proposal && (
          <p>
            Novo horário proposto · {stamp(r.proposal.starts_at)}{" "}
            {r.proposal.mine && "· Aguardando resposta"}
          </p>
        )}
        {(can("booking") || can("reschedule")) && (
          <AvailableSlots r={r} run={run} version={version + revision} />
        )}
        {r.status === "AWAITING_CONFIRMATION" && (
          <p>
            Revise o atendimento. Em caso de divergência, preserve o histórico e
            procure o suporte antes de confirmar.
          </p>
        )}
        {r.status === "IN_PROGRESS" && (
          <p>Se precisar interromper o atendimento, procure o suporte.</p>
        )}
        <div className="tabs">
          {Object.entries(commands)
            .filter(([key]) => can(key))
            .map(([action, title]) => (
              <button
                key={action}
                onClick={() => {
                  if (window.confirm(title + "?"))
                    void run(
                      action,
                      action.startsWith("reschedule/")
                        ? { proposal: r.proposal?.id }
                        : {},
                    );
                }}
              >
                {title}
              </button>
            ))}
        </div>
        {["reject", "cancel"].filter(can).map((a) => (
          <details key={a} className="card">
            <summary>
              {a === "reject" ? "Recusar solicitação" : "Cancelar serviço"}
            </summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void run(a, Object.fromEntries(new FormData(e.currentTarget)));
              }}
            >
              <label>
                Motivo {a === "reject" ? "(opcional)" : ""}
                <input
                  name="reason"
                  required={a === "cancel"}
                  minLength={a === "cancel" ? 3 : 0}
                  maxLength={350}
                />
              </label>
              <button>
                Confirmar {a === "reject" ? "recusa" : "cancelamento"}
              </button>
            </form>
          </details>
        ))}
      </fieldset>
      <h2>Histórico</h2>
      <ol className="rwTimeline">
        {r.history.map((h) => (
          <li key={h.event_id}>
            <strong>{events[h.action] || labels[h.new_status]}</strong>
            <small>{stamp(h.created_at)} · Recife</small>
            {h.reason}
          </li>
        ))}
      </ol>
    </>
  );
}
function QuoteForm({ previous, run }: { previous: string | null; run: Run }) {
  const [review, set] = useState<Record<string, string>>();
  function prepare(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    set(
      Object.fromEntries(new FormData(e.currentTarget)) as Record<
        string,
        string
      >,
    );
  }
  const fields = {
    labor: "Mão de obra",
    materials: "Materiais",
    extra: "Adicionais",
  };
  return (
    <details className="card">
      <summary>
        {previous ? "Nova versão do orçamento" : "Preparar orçamento"}
      </summary>
      <form hidden={!!review} onSubmit={prepare}>
        <label>
          Descrição
          <textarea
            name="description"
            minLength={5}
            maxLength={2000}
            required
          />
        </label>
        <div className="rwFields">
          {Object.entries(fields).map(([name, label]) => (
            <label key={name}>
              {label} (R$)
              <input
                type="number"
                name={name}
                min="0"
                max="999999999.99"
                step="0.01"
                required
                defaultValue="0"
              />
            </label>
          ))}
          <label>
            Duração (min)
            <input name="duration" type="number" min="15" max="720" required />
          </label>
          <label>
            Validade (Recife)
            <input name="validUntil" type="datetime-local" required />
          </label>
        </div>
        <button>Revisar orçamento</button>
      </form>
      {review && (
        <>
          <p>{review.description}</p>
          {Object.entries(fields).map(([name, label]) => (
            <p key={name}>
              {label} · {money(review[name])}
            </p>
          ))}
          <strong>
            Total{" "}
            {money(
              Object.keys(fields).reduce((n, k) => n + Number(review[k]), 0),
            )}
          </strong>
          <p>
            {review.duration} min · Até {stamp(review.validUntil + ":00-03:00")}
          </p>
          <div className="tabs">
            <button
              onClick={() =>
                run("quotes", {
                  ...review,
                  previous,
                  duration: Number(review.duration),
                  validUntil: review.validUntil + ":00-03:00",
                })
              }
            >
              Enviar orçamento
            </button>
            <button className="secondary" onClick={() => set(undefined)}>
              Editar
            </button>
          </div>
        </>
      )}
    </details>
  );
}
function AvailableSlots({
  r,
  run,
  version,
}: {
  r: Detail;
  run: Run;
  version: number;
}) {
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "America/Recife",
  });
  const [day, set] = useState(today);
  const [time, pick] = useState("");
  const { data, error } = useResource<Slot[]>(
    day
      ? "/professionals/" +
          r.profileId +
          "/available-slots?requestId=" +
          r.id +
          "&day=" +
          day
      : "",
    version,
  );
  const slot = data?.find((s) => s.starts_at === time);
  return (
    <details className="card" open={!r.booking}>
      <summary>
        {r.booking ? "Propor reagendamento" : "Agendar serviço"}
      </summary>
      <label>
        Semana a partir de
        <input
          type="date"
          value={day}
          min={today}
          onChange={(e) => {
            set(e.target.value);
            pick("");
          }}
        />
      </label>
      {error ? (
        <p role="alert">{error}</p>
      ) : !day ? (
        <p>Escolha uma data.</p>
      ) : !data ? (
        <p>Buscando horários…</p>
      ) : !data.length ? (
        <p>Nenhum horário disponível nesta semana.</p>
      ) : (
        <label>
          Horários livres (Recife)
          <select
            value={slot ? time : ""}
            onChange={(e) => pick(e.target.value)}
          >
            <option value="">Selecione</option>
            {data.map((s) => (
              <option key={s.starts_at} value={s.starts_at}>
                {stamp(s.starts_at)} – {stamp(s.ends_at).slice(-5)}
              </option>
            ))}
          </select>
        </label>
      )}
      {slot && (
        <>
          <p>
            {r.category} com {r.professional} · {stamp(time)} até{" "}
            {stamp(slot.ends_at)} · {money(r.quotes[0].total)}
          </p>
          <button
            onClick={() =>
              run(r.booking ? "reschedule" : "booking", { startsAt: time })
            }
          >
            {r.booking ? "Enviar proposta de horário" : "Confirmar reserva"}
          </button>
        </>
      )}
    </details>
  );
}
