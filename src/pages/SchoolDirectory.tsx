import { ServiceScene } from "../components/ServiceScene";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  Link,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  PaintRoller,
  Zap,
  Droplets,
  Sparkles,
  BrickWall,
  Hammer,
  Laptop,
  Leaf,
  Armchair,
  Fan,
  KeyRound,
  Wrench,
  Heart,
  MapPin,
} from "lucide-react";
import { Card } from "../components/ui";
import {
  categories,
  profiles,
  regions,
  clean,
  meters,
  money,
  person,
  type Pro,
} from "../services/demoDirectory";
import { save, useSchool, stamp, stages } from "../services/schoolStore";
import { formatDistance, type Place } from "../components/useNearby";
import "../components/ProfessionalMap.css";
const MapView = lazy(() => import("../components/ProfessionalMap"));
const icons = [
  PaintRoller,
  Zap,
  Droplets,
  Sparkles,
  BrickWall,
  Hammer,
  Laptop,
  Leaf,
  Armchair,
  Fan,
  KeyRound,
  Wrench,
];
export function Portrait({ p }: { p: Pro }) {
  const i = p.i,
    hue = (i * 137) % 360;
  const skin = ["#edba92", "#ae6947", "#d99970", "#8f553d", "#f2c6a3"][i % 5];
  return (
    <svg
      className="portrait"
      aria-label={p.name}
      role="img"
      viewBox="0 0 64 64"
    >
      <rect width="64" height="64" fill={"hsl(" + hue + " 65% 86%)"} />
      <path d="M7 65Q8 46 32 46T57 65" fill={"hsl(" + hue + " 54% 38%)"} />
      <rect x="26" y="37" width="12" height="16" rx="6" fill={skin} />
      <ellipse cx="32" cy="29" rx="16" ry="19" fill={skin} />
      <path
        fill={["#261d23", "#58382a", "#382620", "#78442f"][i % 4]}
        d={
          [
            "M15 32Q8 6 30 6Q54 4 49 30L42 18Q22 26 19 20Z",
            "M16 40Q6 12 22 10Q46 -4 50 27L41 17Q21 14 16 40",
            "M15 30Q10 5 32 5T49 31L42 16L34 21L23 16Z",
            "M15 46Q4 7 31 5Q58 6 49 47L43 21L30 14Q19 27 19 22Z",
          ][i % 4]
        }
      />
      <g fill="#302027">
        <circle cx="26" cy="29" r="1.6" />
        <circle cx="38" cy="29" r="1.6" />
      </g>
      <g fill="none" stroke="#432b27" strokeWidth="1.5">
        {i % 3 === 0 && (
          <>
            <circle cx="25" cy="29" r="5" />
            <circle cx="39" cy="29" r="5" />
            <path d="M30 29h4" />
          </>
        )}
        <path d="M27 37q5 5 10 0" />
      </g>
    </svg>
  );
}
function Actions({ p }: { p: Pro }) {
  const { favorites } = useSchool(),
    on = favorites.includes(p.id);
  return (
    <div className="rw-row">
      <button
        className="secondary"
        aria-pressed={on}
        aria-label={on ? "Remover favorito" : "Favoritar"}
        onClick={() =>
          save({
            favorites: on
              ? favorites.filter((x) => x !== p.id)
              : [...favorites, p.id],
          })
        }
      >
        <Heart size={17} fill={on ? "currentColor" : "none"} />
      </button>
      <Link to={"/conversas?pro=" + p.id}>Conversar</Link>
      <Link className="button" to={"/solicitar-servico/" + p.id}>
        Solicitar serviço
      </Link>
    </div>
  );
}
function Info({ p }: { p: Pro }) {
  return (
    <>
      <div className="rw-row">
        <Portrait p={p} />
        <div>
          <Link to={"/profissionais/" + p.id}>
            <strong>{p.name}</strong>
          </Link>
          <p>
            {p.cat.job} · {p.region}
          </p>
        </div>
      </div>
      <p>
        <strong>★ {p.rating.toFixed(1).replace(".", ",")}</strong> ({p.reviews})
        · {p.status} · {p.experience} anos
      </p>
    </>
  );
}
function Profile({ p }: { p: Pro }) {
  const slots: string[] = [];
  const { orders } = useSchool();
  for (
    let i =
      p.availability === "AVAILABLE" ? 1 : p.availability === "BUSY" ? 3 : 7;
    slots.length < 3;
    i++
  ) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    d.setHours(p.start, 0, 0, 0);
    if (
      d.getDay() &&
      d.getDay() <= p.days &&
      !orders.some(
        (o) =>
          o.pro === p.id &&
          o.stage === 4 &&
          Math.abs(o.date - d.getTime()) < 3600000,
      )
    )
      slots.push(stamp(d.getTime()));
  }
  return (
    <>
      <Link to="/profissionais">← Profissionais</Link>
      <Card>
        <Info p={p} />
        <p>{p.bio}</p>
        <p>{p.completed} serviços concluídos · Caruaru, PE</p>
        <Actions p={p} />
      </Card>
      <div className="rw-grid">
        <Card>
          <h2>Serviços</h2>
          {p.services.map((s) => (
            <p key={s.name}>
              {s.name} · {money(s.price)}
            </p>
          ))}
        </Card>
        <Card>
          <h2>Próximos horários</h2>
          <p>
            Segunda a {p.days === 6 ? "sábado" : "sexta"} · {p.start}h às 17h
          </p>
          {slots.map((s) => (
            <p key={s}>{s}</p>
          ))}
        </Card>
        <Card>
          <h2>Avaliações</h2>
          <p>★ 5 · {p.cat.comment}</p>
          <p>
            ★ 5 ·{" "}
            {
              [
                "Chegou no horário e respeitou o orçamento.",
                "Explicou cada etapa e deixou tudo em ordem.",
                "Adorei o resultado e o cuidado com os materiais.",
              ][Math.floor(p.i / 12)]
            }
          </p>
        </Card>
      </div>
      <h2>Portfólio ilustrado</h2>
      <div className="rw-grid">
        {p.services.map((s, j) => (
          <Card key={s.name}>
            <ServiceScene p={p} index={j} />
            <strong>{s.name}</strong>
            <p>{regions[(p.i + j) % 12].label} · Caruaru</p>
          </Card>
        ))}
      </div>
    </>
  );
}
const defaults = {
  category: "",
  q: "",
  status: "",
  rating: "",
  price: "",
  region: "",
  sort: "distance",
  radius: "5",
  favorites: false,
};
let current = regions[6],
  source = "Padrão",
  filters = defaults;
function Directory({ dashboard }: { dashboard: boolean }) {
  const { orders, notices, threads, favorites } = useSchool();
  const [params, setParams] = useSearchParams();
  const [f, set] = useState(filters);
  const [place, locate] = useState(current);
  const [expanded, expand] = useState(false);
  const [gps, status] = useState("");
  const [selected, select] = useState("");
  const [search, type] = useState("");
  const version = useRef(0);
  const busy = gps === "Buscando localização…";
  function update(patch: Partial<typeof defaults>) {
    filters = { ...filters, ...patch };
    set(filters);
    select("");
  }
  useEffect(() => {
    if (params.has("q") || params.has("category")) {
      update({
        ...defaults,
        q: params.get("q") || "",
        category: params.get("category") || "",
      });
      setParams({}, { replace: true });
    }
    return () => {
      version.current++;
    };
  }, [params, setParams]);
  function choose(p: Place, label = "Selecionada", message = "") {
    version.current++;
    source = label;
    current = { ...p };
    locate(current);
    status(message);
    type("");
    update({ sort: "distance" });
  }
  function gpsOnce() {
    const fallback = (reason: string) =>
      choose(
        regions[6],
        "Padrão",
        reason + " Escolha um bairro ou tente novamente.",
      );
    if (!isSecureContext)
      return fallback("A localização requer HTTPS ou localhost.");
    if (!navigator.geolocation)
      return fallback("Navegador sem geolocalização.");
    const n = ++version.current;
    status("Buscando localização…");
    const timeout = window.setTimeout(() => {
      if (n === version.current) fallback("Tempo limite excedido.");
    }, 11500);
    try {
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          clearTimeout(timeout);
          if (n === version.current)
            choose(
              {
                latitude: coords.latitude,
                longitude: coords.longitude,
                label: "Minha localização",
              },
              "Atual",
            );
        },
        (e) => {
          clearTimeout(timeout);
          if (n === version.current)
            fallback(
              e.code === 1
                ? "Permissão negada."
                : e.code === 3
                  ? "Tempo limite excedido."
                  : "Localização indisponível.",
            );
        },
        { timeout: 10000, maximumAge: 0 },
      );
    } catch {
      fallback("Não foi possível obter sua localização.");
    }
  }
  const rows = useMemo(
    () =>
      profiles
        .map((p) => ({ ...p, distanceMeters: meters(place, p) }))
        .filter(
          (p) =>
            (!f.category || p.cat.id === f.category) &&
            (!f.region || p.region === f.region) &&
            (!f.status || p.availability === f.status) &&
            (!f.favorites || favorites.includes(p.id)) &&
            p.rating >= Number(f.rating) &&
            (!f.price || p.price <= Number(f.price)) &&
            p.distanceMeters <= Number(f.radius) * 1000 &&
            clean(
              [p.name, p.region, p.cat.name, p.cat.job, ...p.cat.services].join(
                " ",
              ),
            ).includes(clean(f.q)),
        )
        .sort(
          (a, b) =>
            ({
              rating: b.rating - a.rating,
              price: a.price - b.price,
              experience: b.experience - a.experience,
              available:
                Number(b.availability === "AVAILABLE") -
                Number(a.availability === "AVAILABLE"),
            })[f.sort] || a.distanceMeters - b.distanceMeters,
        ),
    [f, place, favorites],
  );
  const upcoming = orders
    .filter((o) => o.stage === 4)
    .sort((a, b) => a.date - b.date);
  const best = [...rows].sort((a, b) => b.rating - a.rating).slice(0, 3);
  const recommended = rows
    .filter((p) => !best.includes(p) && p.availability === "AVAILABLE")
    .sort(
      (a, b) =>
        b.rating - a.rating + (a.distanceMeters - b.distanceMeters) / 3000,
    )
    .slice(0, 3);
  return (
    <>
      <h1>{dashboard ? "Olá, Professor!" : "Profissionais"}</h1>
      <div className="rw-row">
        <MapPin size={18} />
        <strong>
          {source} · {place.label}
        </strong>
        <button disabled={busy} onClick={gpsOnce}>
          Minha localização
        </button>
        <input
          aria-label="Buscar região"
          placeholder="Buscar região"
          value={search}
          onChange={(e) => type(e.target.value)}
        />
        <select
          aria-label="Escolher bairro"
          value=""
          onChange={(e) => choose(regions[Number(e.target.value)])}
        >
          <option value="" disabled>
            Escolher bairro
          </option>
          {regions.map(
            (r, i) =>
              clean(r.label).includes(clean(search)) && (
                <option key={i} value={i}>
                  {r.label}
                </option>
              ),
          )}
        </select>
      </div>
      {search &&
        !regions.some((r) => clean(r.label).includes(clean(search))) && (
          <small>Nenhum bairro encontrado. Tente Centro ou Salgado.</small>
        )}
      {search && (
        <div className="rw-row">
          {regions
            .filter((r) => clean(r.label).includes(clean(search)))
            .map((r) => (
              <button
                className="secondary"
                key={r.label}
                onClick={() => choose(r)}
              >
                {r.label}
              </button>
            ))}
        </div>
      )}
      {gps && <p role="status">{gps}</p>}
      {dashboard && (
        <div className="rw-categories">
          {categories.map((c, i) => {
            const Icon = icons[i];
            return (
              <button
                key={c.id}
                className="secondary"
                aria-pressed={f.category === c.id}
                onClick={() =>
                  update({ category: f.category === c.id ? "" : c.id })
                }
              >
                <Icon size={16} />
                {c.name}
              </button>
            );
          })}
        </div>
      )}
      {dashboard && (
        <div className="rw-row">
          <h2>Profissionais próximos · {rows.length}</h2>
          <button
            className="secondary"
            aria-expanded={expanded}
            onClick={() => expand(!expanded)}
          >
            {expanded ? "Fechar filtros" : "Filtros · " + f.radius + " km"}
          </button>
        </div>
      )}
      {(!dashboard || expanded) && (
        <div className="rw-filters">
          <input
            aria-label="Filtrar profissionais"
            placeholder="Nome ou especialidade"
            value={f.q}
            onChange={(e) => update({ q: e.target.value })}
          />
          <select
            aria-label="Categoria"
            value={f.category}
            onChange={(e) => update({ category: e.target.value })}
          >
            <option value="">Todas as categorias</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Região de atendimento"
            value={f.region}
            onChange={(e) => update({ region: e.target.value })}
          >
            <option value="">Todos os bairros</option>
            {regions.map((r) => (
              <option key={r.label}>{r.label}</option>
            ))}
          </select>
          <select
            aria-label="Disponibilidade"
            value={f.status}
            onChange={(e) => update({ status: e.target.value })}
          >
            <option value="">Disponibilidade</option>
            <option value="AVAILABLE">Disponível</option>
            <option value="BUSY">Ocupado</option>
            <option value="OFFLINE">Indisponível</option>
          </select>
          <select
            aria-label="Avaliação mínima"
            value={f.rating}
            onChange={(e) => update({ rating: e.target.value })}
          >
            <option value="">Avaliação</option>
            {[4.5, 4.7, 4.8, 4.9, 5].map((n) => (
              <option value={n} key={n}>
                ★ {n} ou mais
              </option>
            ))}
          </select>
          <input
            type="number"
            min="0"
            aria-label="Preço máximo"
            placeholder="Até R$"
            value={f.price}
            onChange={(e) => update({ price: e.target.value })}
          />
          <select
            aria-label="Raio"
            value={f.radius}
            onChange={(e) => update({ radius: e.target.value })}
          >
            {[2, 5, 10, 20, 50].map((n) => (
              <option key={n} value={n}>
                {n} km
              </option>
            ))}
          </select>
          <select
            aria-label="Ordenar"
            value={f.sort}
            onChange={(e) => update({ sort: e.target.value })}
          >
            {Object.entries({
              distance: "Mais próximos",
              rating: "Melhor avaliação",
              price: "Menor preço",
              experience: "Maior experiência",
              available: "Disponíveis agora",
            }).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <button
            className="secondary"
            aria-pressed={f.favorites}
            onClick={() => update({ favorites: !f.favorites })}
          >
            Favoritos ({favorites.length})
          </button>
          <button className="secondary" onClick={() => update(defaults)}>
            Limpar filtros
          </button>
        </div>
      )}
      {!dashboard && <h2>Profissionais próximos · {rows.length}</h2>}
      <div className="rw-split">
        <div className="geo">
          <Suspense fallback="Carregando mapa…">
            <MapView
              place={place}
              items={rows}
              radius={Number(f.radius)}
              selected={selected}
              select={select}
              choose={(p) => choose(p)}
              onLocate={gpsOnce}
              locating={busy}
              localOnly={source === "Atual" || place.label === "Centro do mapa"}
              school
            />
          </Suspense>
          <button className="secondary" onClick={() => locate({ ...place })}>
            Centralizar mapa
          </button>
          {selected && (
            <Card>
              <Info p={person(selected)} />
              <p>A partir de {money(person(selected).price)}</p>
              <Link to={"/profissionais/" + selected}>Ver perfil</Link>
            </Card>
          )}
        </div>
        <div className="rw-results">
          {!rows.length && (
            <Card>
              <p>Nenhum profissional neste raio com os filtros atuais.</p>
              <button onClick={() => update({ ...defaults, radius: "50" })}>
                Buscar em 50 km
              </button>
              <button className="secondary" onClick={() => choose(regions[6])}>
                Voltar ao Centro
              </button>
            </Card>
          )}
          {rows.map((p, i) => (
            <article
              key={p.id}
              className={"card " + (selected === p.id ? "rw-picked" : "")}
              ref={(el) => {
                if (el && p.id === selected)
                  el.parentElement!.scrollTop = el.offsetTop;
              }}
            >
              <Info p={p} />
              <p>A partir de {money(p.price)}</p>
              <div className="rw-row">
                <button className="secondary" onClick={() => select(p.id)}>
                  #{i + 1} · {formatDistance(p.distanceMeters)}
                </button>
                <Link to={"/profissionais/" + p.id}>Ver perfil</Link>
              </div>
              <Actions p={p} />
            </article>
          ))}
        </div>
      </div>
      {dashboard && (
        <>
          <div className="rw-grid">
            {[
              ["Recomendados", recommended],
              ["Mais bem avaliados", best],
            ].map(
              ([title, list]) =>
                (list as typeof rows).length > 0 && (
                  <Card key={String(title)}>
                    <h2>{String(title)}</h2>
                    {(list as typeof rows).map((p) => (
                      <div key={p.id} className="rw-line">
                        <Info p={p} />
                      </div>
                    ))}
                  </Card>
                ),
            )}
          </div>
          <div className="rw-grid">
            {["Em andamento", "Próximos agendamentos"].map((title, i) => (
              <Card key={title}>
                <h2>{title}</h2>
                {(i
                  ? upcoming
                  : orders.filter((o) => o.stage < 7 && o.stage !== 4)
                )
                  .slice(0, 3)
                  .map((o) => (
                    <Link
                      className="rw-line"
                      key={o.id}
                      to={"/solicitacoes/" + o.id}
                    >
                      {person(o.pro).name} · {o.title}
                      <p>{i ? stamp(o.date) : stages[o.stage]}</p>
                    </Link>
                  ))}
                <Link to={i ? "/agenda" : "/solicitacoes"}>Ver todos</Link>
              </Card>
            ))}
            <Card>
              <h2>Conversas recentes</h2>
              {threads
                .filter((t) => !t.archived)
                .slice(0, 3)
                .map((t) => (
                  <Link
                    key={t.pro}
                    className="rw-line"
                    to={"/conversas?pro=" + t.pro}
                  >
                    {person(t.pro).name}
                    {t.unread ? " •" : ""}
                    <p>{t.messages.at(-1)?.text}</p>
                  </Link>
                ))}
            </Card>
            <Card>
              <h2>Notificações</h2>
              {notices.slice(0, 3).map((n, i) => (
                <Link
                  key={i}
                  className="rw-line"
                  to={n.url}
                  onClick={() =>
                    save({
                      notices: notices.map((x) =>
                        x === n ? { ...x, read: true } : x,
                      ),
                    })
                  }
                >
                  {n.text}
                </Link>
              ))}
            </Card>
          </div>
        </>
      )}
    </>
  );
}
export function SchoolDirectory() {
  const { id } = useParams(),
    { pathname } = useLocation();
  if (id)
    return person(id) ? (
      <Profile p={person(id)} />
    ) : (
      <Link to="/profissionais">Consultar catálogo</Link>
    );
  if (pathname === "/servicos")
    return (
      <>
        <h1>Serviços</h1>
        <div className="rw-grid">
          {categories.map((c, i) => {
            const Icon = icons[i],
              people = profiles.filter((p) => p.cat === c),
              prices = people.flatMap((p) => p.services.map((s) => s.price));
            return (
              <Card key={c.id}>
                <Icon size={28} />
                <h2>{c.name}</h2>
                <p>{c.description}</p>
                <p>
                  {people.length} profissionais · {money(Math.min(...prices))} a{" "}
                  {money(Math.max(...prices))}
                </p>
                {people
                  .filter((p) => p.availability === "AVAILABLE")
                  .map((p) => (
                    <Link
                      className="rw-line"
                      key={p.id}
                      to={"/profissionais/" + p.id}
                    >
                      {p.name} · Disponível
                    </Link>
                  ))}
                <Link className="button" to={"/profissionais?category=" + c.id}>
                  Ver no mapa
                </Link>
              </Card>
            );
          })}
        </div>
      </>
    );
  return <Directory dashboard={pathname === "/dashboard"} />;
}
