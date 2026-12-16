import { Link } from "react-router-dom";
import { useResource, useRealtime } from "../../components/chat/Communication";
import type { BookingSummary } from "./model";
import { labels, stamp } from "../../services/requestService";
import { useState } from "react";
import { Plus, Trash2, ChevronLeft, ChevronRight } from "lucide-react";
import { days, today, type Props, type Slot, type Exception } from "./model";

export function Availability({ p, save }: Props) {
  const [slots, set] = useState<Slot[]>(p.week);
  const [editing, edit] = useState<Exception>();
  const [error, fail] = useState("");
  const [source, copy] = useState(1);
  const [targets, select] = useState<number[]>([]);
  const update = (s: Slot, next: Partial<Slot>) =>
    set(slots.map((row) => (row === s ? { ...s, ...next } : row)));
  const remove = (s: Slot) => set(slots.filter((x) => x !== s));
  return (
    <>
      <div className="card">
        <h2>Semana de trabalho</h2>
        <p>
          Horário de Recife. Deixe um intervalo entre turnos para suas pausas.
        </p>
        {days.map((name, i) => (
          <div className="prDay" key={name}>
            <strong>{name}</strong>
            <div>
              {slots
                .filter((s) => s.weekday === i)
                .map((s, k) => (
                  <div className="prRow" key={k}>
                    <input
                      type="time"
                      aria-label={name + " início " + (k + 1)}
                      value={s.start}
                      onChange={(e) => update(s, { start: e.target.value })}
                    />
                    até
                    <input
                      type="time"
                      aria-label={name + " fim " + (k + 1)}
                      value={s.end}
                      onChange={(e) => update(s, { end: e.target.value })}
                    />
                    <button
                      className="secondary"
                      aria-label={"Excluir turno de " + name}
                      onClick={() => remove(s)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              {!slots.some((s) => s.weekday === i) && <small>Folga</small>}
            </div>
            <button
              className="secondary"
              aria-label={"Adicionar turno de " + name}
              onClick={() =>
                set([...slots, { weekday: i, start: "08:00", end: "12:00" }])
              }
            >
              <Plus size={16} />
            </button>
          </div>
        ))}
        <details>
          <summary>Copiar horários para outros dias</summary>
          <select
            aria-label="Copiar de"
            value={source}
            onChange={(e) => copy(+e.target.value)}
          >
            {days.map((d, i) => (
              <option value={i} key={i}>
                {d}
              </option>
            ))}
          </select>
          <div className="prRow">
            {days.map((d, i) => (
              <label key={d}>
                <input
                  type="checkbox"
                  checked={targets.includes(i)}
                  onChange={(e) =>
                    select(
                      e.target.checked
                        ? [...targets, i]
                        : targets.filter((t) => t !== i),
                    )
                  }
                />
                {d}
              </label>
            ))}
          </div>
          <button
            className="secondary"
            onClick={() => {
              set([
                ...slots.filter((s) => !targets.includes(s.weekday)),
                ...targets.flatMap((weekday) =>
                  slots
                    .filter((s) => s.weekday === source)
                    .map((s) => ({ ...s, weekday })),
                ),
              ]);
              select([]);
            }}
          >
            Substituir turnos selecionados
          </button>
        </details>
        <button
          onClick={async () => {
            const sorted = slots
              .slice()
              .sort(
                (a, b) =>
                  a.weekday - b.weekday || a.start.localeCompare(b.start),
              );
            if (
              sorted.some(
                (s, i) =>
                  !s.start ||
                  s.start >= s.end ||
                  (sorted[i - 1]?.weekday === s.weekday &&
                    sorted[i - 1].end > s.start),
              )
            )
              return fail(
                "Confira os horários. O início deve vir antes do fim e os turnos não podem se sobrepor.",
              );
            fail("");
            if (await save("/availability", sorted, "PUT")) set(sorted);
          }}
        >
          Salvar horários
        </button>
        {error && <p role="alert">{error}</p>}
      </div>
      <div className="card">
        <h2>Folgas e horários extras</h2>
        <form
          key={editing?.id || "new"}
          className="prGrid"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const d = Object.fromEntries(new FormData(form));
            if (d.full) {
              d.start = "00:00";
              d.end = "24:00";
            }
            delete d.full;
            if (
              await save(
                "/availability/exceptions" + (editing ? "/" + editing.id : ""),
                d,
                editing ? "PATCH" : "POST",
              )
            ) {
              edit(undefined);
              form.reset();
            }
          }}
        >
          <label>
            Data
            <input
              type="date"
              name="day"
              required
              defaultValue={editing?.day || today()}
            />
          </label>
          <label>
            Tipo
            <select name="type" defaultValue={editing?.type}>
              <option value="UNAVAILABLE">Bloqueio ou folga</option>
              <option value="EXTRA_AVAILABILITY">Horário extra</option>
            </select>
          </label>
          <label>
            Início
            <input
              type="time"
              name="start"
              defaultValue={editing?.start || "08:00"}
            />
          </label>
          <label>
            Fim
            <input
              type="time"
              name="end"
              defaultValue={
                editing?.end === "24:00" ? "23:59" : editing?.end || "18:00"
              }
            />
          </label>
          <label>
            <input
              type="checkbox"
              name="full"
              defaultChecked={editing?.end === "24:00"}
            />{" "}
            Dia inteiro
          </label>
          <label>
            Motivo privado
            <input
              name="reason"
              maxLength={200}
              defaultValue={editing?.reason}
            />
          </label>
          <button>{editing ? "Salvar exceção" : "Adicionar exceção"}</button>
          {editing && (
            <button
              type="button"
              className="secondary"
              onClick={() => edit(undefined)}
            >
              Cancelar
            </button>
          )}
        </form>
        {p.exceptions.map((x) => (
          <div className="prRow" key={x.id}>
            <span>
              {x.day.split("-").reverse().join("/")} · {x.start}–{x.end} ·{" "}
              {x.type === "UNAVAILABLE" ? "Bloqueio" : "Extra"} {x.reason}
            </span>
            <button className="secondary" onClick={() => edit(x)}>
              Editar
            </button>
            <button
              className="secondary"
              onClick={async () => {
                if (
                  await save(
                    "/availability/exceptions/" + x.id,
                    undefined,
                    "DELETE",
                  )
                )
                  edit(undefined);
              }}
            >
              Remover
            </button>
          </div>
        ))}
      </div>
    </>
  );
}
function shift(date: string, days: number) {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function periods(
  day: string,
  p: Pick<Props["p"], "week" | "exceptions">,
) {
  const weekday = new Date(day + "T12:00Z").getUTCDay();
  const changes = p.exceptions.filter((e) => e.day === day);
  const spans = [
    ...p.week.filter((s) => s.weekday === weekday),
    ...changes.filter((e) => e.type === "EXTRA_AVAILABILITY"),
  ];
  const breaks = changes.filter((e) => e.type === "UNAVAILABLE");
  const bounds = [
    ...new Set([...spans, ...breaks].flatMap((x) => [x.start, x.end])),
  ].sort();
  const result: { start: string; end: string; blocked: boolean }[] = [];
  bounds.slice(0, -1).forEach((start, i) => {
    const inside = (s: { start: string; end: string }) =>
      s.start <= start && s.end > start;
    const blocked = breaks.some(inside);
    if (!blocked && !spans.some(inside)) return;
    const prior = result.at(-1);
    if (prior && prior.end === start && prior.blocked === blocked)
      prior.end = bounds[i + 1];
    else result.push({ start, end: bounds[i + 1], blocked });
  });
  return result;
}
export function Calendar({ p }: Pick<Props, "p">) {
  const { version } = useRealtime();
  const calendar = useResource<BookingSummary>(
    p.bookingsEnabled ? "/professionals/me/calendar" : "",
    version,
  );
  const source = calendar.data || p;
  const appointments = source.bookingsEnabled ? source.appointments : [];
  const at = (value: string) =>
    new Date(value).toLocaleDateString("sv-SE", { timeZone: "America/Recife" });
  const [day, go] = useState(today);
  const [mode, set] = useState(7);
  const date = new Date(day + "T12:00Z");
  const first = day.slice(0, 8) + "01";
  const month = (by: number) =>
    new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + by, 1))
      .toISOString()
      .slice(0, 10);
  const start =
    mode === 1 ? day : mode === 7 ? shift(day, -date.getUTCDay()) : first;
  const move = (n: number) => go(mode === 30 ? month(n) : shift(day, mode * n));
  const count = mode === 30 ? Number(shift(month(1), -1).slice(-2)) : mode;
  return (
    <div className="card">
      <div className="prRow">
        {["Dia", "Semana", "Mês"].map((x, i) => (
          <button
            key={x}
            className={mode === [1, 7, 30][i] ? "" : "secondary"}
            onClick={() => set([1, 7, 30][i])}
          >
            {x}
          </button>
        ))}
        <button className="secondary" onClick={() => go(today())}>
          Hoje
        </button>
      </div>
      <div className="prRow">
        <button aria-label="Anterior" onClick={() => move(-1)}>
          <ChevronLeft />
        </button>
        <input
          type="date"
          aria-label="Data da agenda"
          value={day}
          onChange={(e) => {
            if (e.target.value) go(e.target.value);
          }}
        />
        <button aria-label="Próximo" onClick={() => move(1)}>
          <ChevronRight />
        </button>
      </div>
      <p>
        Horários de Recife ·{" "}
        {source.bookingsEnabled
          ? "Reservas e disponibilidade"
          : "Disponibilidade"}
      </p>
      {calendar.error && <p role="alert">{calendar.error}</p>}
      <div className={"prCalendar " + (mode === 1 ? "single" : "")}>
        {Array.from({ length: count }, (_, i) => {
          const d = shift(start, i),
            occupied = appointments.filter((a) => at(a.startsAt) === d),
            rows = periods(d, {
              ...p,
              exceptions: [
                ...p.exceptions,
                ...occupied.map((a) => ({
                  id: a.id,
                  day: d,
                  type: "UNAVAILABLE" as const,
                  reason: "",
                  start: stamp(a.startsAt).slice(-5),
                  end: stamp(a.endsAt).slice(-5),
                })),
              ],
            });
          return (
            <button
              key={d}
              className="secondary"
              aria-current={d === today() ? "date" : undefined}
              onClick={() => {
                go(d);
                set(1);
              }}
            >
              <strong>
                {days[new Date(d + "T12:00Z").getUTCDay()].slice(0, 3)}{" "}
                {d.slice(8)}/{d.slice(5, 7)}
              </strong>
              {occupied.map((a) => (
                <small key={a.id}>
                  {stamp(a.startsAt).slice(-5)} · {a.title}
                </small>
              ))}
              {!rows.length && <small>Folga</small>}
              {rows.map((s) => (
                <small key={s.start}>
                  {s.blocked ? "Bloqueado" : "Disponível"} {s.start}–{s.end}
                </small>
              ))}
            </button>
          );
        })}
      </div>
      {appointments
        .filter(
          (a) =>
            at(a.startsAt) >= start && at(a.startsAt) < shift(start, count),
        )
        .map((a) => (
          <p key={a.id}>
            <Link to={"/professional/requests/" + a.requestId}>
              {a.title} · {stamp(a.startsAt)} – {stamp(a.endsAt).slice(-5)} ·{" "}
              {(+new Date(a.endsAt) - +new Date(a.startsAt)) / 60000} min ·{" "}
              {labels[a.status]}
            </Link>
          </p>
        ))}
    </div>
  );
}
