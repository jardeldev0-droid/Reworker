import {demo} from "../services/demo";
import {
  localId,
  localProfessional,
  matchesLocal,
} from "../services/localProfessional";
import { useLocalChatAccess } from "../components/chat/LocalConversation";
import { useRealtime } from "../components/chat/Communication";
import { money, days } from "../pages/professional/model";
import { lazy, Suspense } from "react";
const Gallery = lazy(() =>
  import("./professional/Editors").then((m) => ({ default: m.Gallery })),
);
import "./professional/panel.css";
import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { CategoryCard } from "../components/services/CategoryCard";
import { ServicePicker } from "../components/services/ServicePicker";
import { Avatar, Card, EmptyState } from "../components/ui";
import { Dashboard } from "./Dashboard";
import { useAccount } from "../layouts/MainLayout";
import {
  professionalService,
  type PublicProfile,
} from "../services/professionalService";

export function Catalog({ services = false }: { services?: boolean }) {
  const { id } = useParams();
  const { categories, user } = useAccount();
  const { bookingsEnabled, enabled } = useRealtime();
  const [params, setParams] = useSearchParams();
  const chat = useLocalChatAccess();
  const preview = localProfessional(categories);
  const showPreview =
    preview && matchesLocal(preview, Object.fromEntries(params));

  const cat = params.get("category");
  const [list, setPeople] = useState<PublicProfile[]>();
  const [error, setError] = useState("");
  const [next, more] = useState(false);
  const page = Number(params.get("page")) || 1;
  function filter(changes: Record<string, string>) {
    const updated = new URLSearchParams(params);
    updated.delete("page");
    for (const [k, v] of Object.entries(changes)) {
      if (v) updated.set(k, v);
      else updated.delete(k);
    }
    setParams(updated);
  }
  useEffect(() => {
    if (id === localId) return;
    if (services || (!id && params.has("nearby"))) return;
    const ctrl = new AbortController();
    setError("");
    setPeople(undefined);
    const timer = setTimeout(async () => {
      try {
        const rows = id
          ? [await professionalService.detail(id, ctrl.signal)]
          : await professionalService.list(params, ctrl.signal);
        if (!ctrl.signal.aborted) {
          setPeople(rows);
          more(rows.length === 12);
        }
      } catch (e) {
        if (!ctrl.signal.aborted) setError((e as Error).message);
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [services, params, id]);
  const rows =
    id === localId
      ? preview
        ? [preview]
        : []
      : !id && list && preview && showPreview && page === 1
        ? [preview, ...list]
        : list;
  if (!services && !id && params.has("nearby"))
    return <Dashboard catalog category={cat || ""} />;
  return (
    <>
      {id && <h1>Perfil profissional</h1>}
      {id ? (
        <Link to="/profissionais">Voltar ao catálogo</Link>
      ) : (
        <ServicePicker
          categories={categories}
          selected={cat || ""}
          onSelect={(category) => filter({ category })}
        />
      )}
      {!services && !id && (
        <details className="card proPanel">
          <summary>Filtros e ordenação</summary>
          <form
            className="prGrid"
            key={params.toString()}
            onSubmit={(e) => {
              e.preventDefault();
              filter(
                Object.fromEntries(new FormData(e.currentTarget)) as Record<
                  string,
                  string
                >,
              );
            }}
          >
            {Object.entries({
              q: "Nome ou especialidade",
              city: "Cidade",
              state: "UF",
              experience: "Experiência mínima (anos)",
              minPrice: "Preço mínimo (R$)",
              maxPrice: "Preço máximo (R$)",
            }).map(([k, v], i) => (
              <label key={k}>
                {v}
                <input
                  name={k}
                  type={i < 3 ? "text" : "number"}
                  step={i > 3 ? ".01" : "1"}
                  min="0"
                  maxLength={k === "state" ? 2 : 100}
                  defaultValue={params.get(k) || ""}
                />
              </label>
            ))}
            <label>
              Disponibilidade
              <select
                name="availability"
                defaultValue={params.get("availability") || ""}
              >
                <option value="">Todas</option>
                <option value="AVAILABLE">Disponível</option>
                <option value="BUSY">Ocupado</option>
                <option value="OFFLINE">Indisponível</option>
              </select>
            </label>
            <label>
              Ordenar
              <select name="sort" defaultValue={params.get("sort") || "name"}>
                <option value="name">Nome</option>
                <option value="price">Menor preço</option>
                <option value="experience">Maior experiência</option>
              </select>
            </label>
            <button>Aplicar filtros</button>
            <button
              type="button"
              className="secondary"
              onClick={() => setParams({})}
            >
              Limpar filtros
            </button>
          </form>
          <Link to={"?nearby=1" + (cat ? "&category=" + cat : "")}>
            Ordenar por proximidade no mapa
          </Link>
        </details>
      )}
      {services ? (
        <>
          {preview && showPreview && (
            <Card>
              <div className="professional">
                <Avatar name={preview.users.name} />
                <div className="grow">
                  <strong>Rafael Lima</strong>{" "}
                  <span className="badge">Teste</span>
                  <small>
                    Pintura · Caruaru, PE ·{" "}
                    {money(preview.professional_services[0])}
                  </small>
                </div>
                <Link to={"/profissionais/" + localId}>Ver perfil</Link>
              </div>
            </Card>
          )}
          <div className="catalog">
            {categories
              .filter((c) => !cat || c.id === cat)
              .map((c) => (
                <CategoryCard key={c.id} c={c} />
              ))}
          </div>
        </>
      ) : error && id !== localId ? (
        <p role="alert">{error}</p>
      ) : !rows ? (
        <p>Carregando…</p>
      ) : rows.length ? (
        rows.map((p) => (
          <Card key={p.id}>
            <div className="professional">
              {p.photo ? (
                <img className="avatar" src={p.photo} alt="" />
              ) : (
                <Avatar name={p.users.name} />
              )}
              <div className="grow">
                <strong>{p.users.name}</strong>
                <small>
                  {p.id === localId
                    ? p.professional_services[0].name
                    : categories
                        .filter((c) =>
                          p.professional_services.some(
                            (s) => s.category_id === c.id,
                          ),
                        )
                        .map((c) => c.name)
                        .join(" · ")}
                </small>
              </div>
              {p.id === localId ? (
                <span className="badge">Teste</span>
              ) : (
                <span>
                  {
                    {
                      AVAILABLE: "Disponível",
                      BUSY: "Ocupado",
                      OFFLINE: "Offline",
                    }[p.availability_status]
                  }
                </span>
              )}
              {!id && <Link to={"/profissionais/" + p.id}>Perfil</Link>}
            </div>
            <p>
              {p.regions.map((r) => r.city + " / " + r.state).join(" · ")} ·{" "}
              {p.experience_years} anos de experiência
            </p>
            {p.professional_services.map((s) => (
              <p key={s.category_id}>
                <strong>{s.name}</strong> · {money(s)}{" "}
                {id && <small>{s.description}</small>}
              </p>
            ))}
            {id && (
              <div className="proPanel">
                <h3>Horários de trabalho · Recife</h3>
                {p.week?.map((w) => (
                  <p key={w.weekday + w.start}>
                    {days[w.weekday]} · {w.start}–{w.end}
                  </p>
                ))}
                <h3>Portfólio</h3>
                <Suspense fallback="Carregando…">
                  <Gallery works={p.portfolio || []} />
                </Suspense>
              </div>
            )}
            {id && (
              <>
                {p.id === localId && chat.allowed && !enabled && (
                  <Link className="button" to="/conversas">
                    Conversar com Rafael
                  </Link>
                )}
                {p.id !== localId &&
                  user.role === "CLIENT" &&
                  (demo || bookingsEnabled) && (
                    <Link className="button" to={"/solicitar-servico/" + p.id}>
                      Solicitar serviço
                    </Link>
                  )}
                <p>{p.bio || "Sem apresentação."}</p>
                <small>
                  {p.id === localId
                    ? "Perfil local"
                    : p.verification_status === "VERIFIED"
                      ? "Perfil verificado"
                      : "Verificação pendente"}
                </small>
              </>
            )}
          </Card>
        ))
      ) : (
        <EmptyState>Nenhum perfil encontrado.</EmptyState>
      )}
      {!services && !id && !params.has("nearby") && (
        <div className="prRow">
          {page > 1 && (
            <button
              className="secondary"
              onClick={() => filter({ page: String(page - 1) })}
            >
              Anterior
            </button>
          )}
          {next && list && (
            <button onClick={() => filter({ page: String(page + 1) })}>
              Próxima página
            </button>
          )}
        </div>
      )}
    </>
  );
}
