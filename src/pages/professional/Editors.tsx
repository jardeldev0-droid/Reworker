import { useEffect, useState, useRef, lazy, Suspense } from "react";
import { useAccount } from "../../layouts/MainLayout";
import { Trash2, X } from "lucide-react";
import { api } from "../../services/api";
import { authService } from "../../services/authService";
import {
  pricing,
  money,
  type Service,
  type Props,
  type Area,
  type Work,
} from "./model";
import { radii, type Place } from "../../components/useNearby";
import "../../components/ProfessionalMap.css";
const MapView = lazy(() => import("../../components/ProfessionalMap"));
const formats = "image/png,image/jpeg,image/webp";
function usePreview() {
  const [file, pick] = useState<File>();
  const [url, set] = useState("");
  useEffect(() => {
    if (!file) {
      set("");
      return;
    }
    const src = URL.createObjectURL(file);
    set(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  return { pick, file, url };
}
function AvatarEditor({ save }: Pick<Props, "save">) {
  const input = useRef<HTMLInputElement>(null);
  const { user, setUser } = useAccount();
  const { file, pick, url } = usePreview();
  const [err, fail] = useState("");
  async function change(remove: boolean) {
    try {
      const body = new FormData();
      if (!remove) {
        if (!file) return;
        body.set("image", file);
      }
      if (
        await save(
          "/me/avatar",
          remove ? undefined : body,
          remove ? "DELETE" : "PATCH",
        )
      ) {
        pick(undefined);
        if (input.current) input.current.value = "";
        setUser(await authService.me());
      }
    } catch {
      fail("Falha ao atualizar a foto.");
    }
  }
  return (
    <div className="card">
      <h2>Foto de perfil</h2>
      <div className="prRow">
        {(url || user.avatar_url) && (
          <img
            className="prAvatarPreview"
            src={url || user.avatar_url || undefined}
            alt={url ? "Prévia da foto" : "Minha foto"}
          />
        )}
        {(file || user.avatar_url) && (
          <button
            type="button"
            className="secondary prRemoveAvatar"
            aria-label={file ? "Cancelar seleção" : "Remover foto"}
            title={file ? "Cancelar seleção" : "Remover foto"}
            onClick={() => {
              fail("");
              if (!file) return change(true);
              pick(undefined);
              if (input.current) input.current.value = "";
            }}
          >
            {file ? <X size={16} /> : <Trash2 size={16} />}
          </button>
        )}
        <label>
          Selecionar foto
          <input
            ref={input}
            type="file"
            accept={formats}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              pick(undefined);
              fail("");
              if (f && f.size <= 5242880 && formats.split(",").includes(f.type))
                pick(f);
              else fail("Selecione uma imagem de até 5 MB.");
            }}
          />
        </label>
        {file && (
          <button onClick={() => change(false)}>Salvar foto</button>
        )}
      </div>
      {err && <p role="alert">{err}</p>}
    </div>
  );
}
export function Profile({ p, save, step = 0 }: Props & { step?: number }) {
  const { categories, user } = useAccount();
  return (
    <>
      {step !== 2 && <AvatarEditor save={save} />}
      <form
        className="card prGrid"
        onSubmit={(e) => {
          e.preventDefault();
          const d = Object.fromEntries(new FormData(e.currentTarget));
          save("", {
            ...d,
            ...("experience_years" in d
              ? {
                  experience_years:
                    d.experience_years === ""
                      ? undefined
                      : Number(d.experience_years),
                  primary_category_id: d.primary_category_id || null,
                  hourly_rate: d.hourly_rate || null,
                }
              : {}),
          });
        }}
      >
        {step !== 2 && (
          <label>
            Nome de exibição
            <input
              name="display_name"
              minLength={2}
              required
              maxLength={80}
              defaultValue={p.display_name ?? user.name}
            />
          </label>
        )}
        {step !== 1 && (
          <>
            <label>
              Especialidade principal
              <select
                name="primary_category_id"
                defaultValue={p.primary_category_id || ""}
              >
                <option value="">Selecione</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Anos de experiência
              <input
                name="experience_years"
                type="number"
                min={0}
                max={100}
                defaultValue={p.experience_years ?? ""}
              />
            </label>
            <label>
              Valor por hora (R$)
              <input
                type="number"
                name="hourly_rate"
                min="0"
                step=".01"
                defaultValue={p.hourly_rate ?? ""}
              />
            </label>
            <label className="prWide">
              Apresentação
              <textarea
                name="bio"
                rows={5}
                maxLength={1500}
                defaultValue={p.bio ?? ""}
                placeholder="Conte quais trabalhos realiza. Não inclua dados de contato."
              />
            </label>
          </>
        )}
        <button>Salvar perfil</button>
      </form>
    </>
  );
}
export function Services({ p, save }: Props) {
  const { categories } = useAccount();
  const [s, edit] = useState<Service>();
  const [mode, set] = useState<string>("STARTING");
  function choose(next?: Service) {
    edit(next);
    set(next?.pricing || "STARTING");
  }
  return (
    <>
      <form
        key={s?.id || "new"}
        className="card prGrid"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const d = Object.fromEntries(new FormData(form));
          if (
            await save(
              "/services" + (s ? "/" + s.id : ""),
              {
                ...d,
                base_price: d.base_price || null,
                is_active: s?.is_active ?? true,
              },
              s ? "PATCH" : "POST",
            )
          ) {
            choose();
            form.reset();
          }
        }}
      >
        <label>
          Categoria
          <select
            name="category_id"
            required
            defaultValue={
              s?.category_id ||
              (p.services.some(
                (row) => row.category_id === p.primary_category_id,
              )
                ? ""
                : p.primary_category_id) ||
              ""
            }
          >
            <option value="">Selecione</option>
            {categories.map((c) => (
              <option
                key={c.id}
                value={c.id}
                disabled={p.services.some(
                  (row) => row.category_id === c.id && row.id !== s?.id,
                )}
              >
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Descrição
          <input
            name="description"
            required
            minLength={2}
            maxLength={1200}
            defaultValue={s?.description || ""}
          />
        </label>
        <label>
          Modalidade
          <select
            name="pricing"
            value={mode}
            onChange={(e) => set(e.target.value)}
          >
            {Object.entries(pricing).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        {mode !== "QUOTE" && (
          <label>
            Preço (R$)
            <input
              type="number"
              name="base_price"
              required
              step=".01"
              min="0"
              defaultValue={s?.base_price || ""}
            />
          </label>
        )}
        <small className="prWide">
          O preço inicial é uma referência. O valor final depende do orçamento.
        </small>
        <button>{s ? "Salvar serviço" : "Adicionar serviço"}</button>
        {s && (
          <button type="button" className="secondary" onClick={() => choose()}>
            Cancelar
          </button>
        )}
      </form>
      {!p.services.length && <p>Nenhum serviço cadastrado.</p>}
      {p.services.map((row) => (
        <div className="card" key={row.id}>
          <h3>
            {row.name} · {money(row)}
          </h3>
          <p>{row.description}</p>
          <div className="prRow">
            <button
              onClick={() => {
                choose(row);
                window.scrollTo(0, 0);
              }}
            >
              Editar
            </button>
            <button
              className="secondary"
              onClick={() =>
                save("/services/" + row.id, { is_active: !row.is_active })
              }
            >
              {row.is_active ? "Desativar" : "Ativar"}
            </button>
            <button
              className="secondary"
              onClick={() => {
                if (confirm("Remover este serviço?")) {
                  choose();
                  save("/services/" + row.id, undefined, "DELETE");
                }
              }}
            >
              Remover
            </button>
          </div>
        </div>
      ))}
    </>
  );
}
export function Gallery({
  works,
  actions,
}: {
  works: Work[];
  actions?: (w: Work, i: number) => React.ReactNode;
}) {
  const [active, set] = useState<Work>();
  const modal = useRef<HTMLDialogElement>(null);
  return (
    <div className="prGallery">
      {!works.length && <p>Nenhum trabalho no portfólio.</p>}
      {works.map((w, i) => (
        <div key={w.id} className="card">
          {w.url ? (
            <button
              className="prImage"
              onClick={() => {
                set(w);
                modal.current?.showModal();
              }}
            >
              <img loading="lazy" src={w.url} alt={w.title} />
            </button>
          ) : (
            <small>Imagem indisponível.</small>
          )}
          <h3>{w.title}</h3>
          <p>{w.description}</p>
          {actions?.(w, i)}
        </div>
      ))}
      <dialog ref={modal} aria-label="Trabalho ampliado">
        <button onClick={() => modal.current?.close()}>Fechar</button>
        {active?.url && <img src={active.url} alt={active.title} />}
      </dialog>
    </div>
  );
}
export function Portfolio({ p, save }: Props) {
  const { pick, url, file } = usePreview();
  const [editing, edit] = useState<Work>();
  function move(i: number, to: number) {
    const ids = p.portfolio.map((w) => w.id);
    ids.splice(to, 0, ...ids.splice(i, 1));
    save("/portfolio/order", { ids });
  }
  return (
    <>
      <form
        key={editing?.id || "new"}
        className="card prGrid"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const d = new FormData(form);
          if (!editing && file) d.set("image", file);
          if (
            await save(
              "/portfolio" + (editing ? "/" + editing.id : ""),
              editing ? Object.fromEntries(d) : d,
              editing ? "PATCH" : "POST",
            )
          ) {
            edit(undefined);
            pick(undefined);
            form.reset();
          }
        }}
      >
        <p className="prWide">
          Use somente fotos autorizadas, sem documentos, rostos ou informações
          privadas de clientes. Até 20 trabalhos, 5 MB por foto.
        </p>
        {!editing && (
          <label>
            Imagem
            <input
              required
              type="file"
              accept={formats}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.setCustomValidity(
                  f && f.size > 5242880 ? "Máximo de 5 MB" : "",
                );
                pick(f);
              }}
            />
          </label>
        )}
        {url && !editing && (
          <img className="prPhoto" src={url} alt="Prévia do trabalho" />
        )}
        <label>
          Título
          <input
            name="title"
            required
            maxLength={120}
            defaultValue={editing?.title}
          />
        </label>
        <label>
          Descrição
          <input
            name="description"
            maxLength={2000}
            defaultValue={editing?.description}
          />
        </label>
        <button>{editing ? "Salvar trabalho" : "Adicionar trabalho"}</button>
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
      <Gallery
        works={p.portfolio}
        actions={(w, i) => (
          <div className="prRow">
            <button onClick={() => edit(w)}>Editar</button>
            <button
              className="secondary"
              disabled={!i}
              aria-label="Mover antes"
              onClick={() => move(i, i - 1)}
            >
              ←
            </button>
            <button
              className="secondary"
              disabled={i === p.portfolio.length - 1}
              aria-label="Mover depois"
              onClick={() => move(i, i + 1)}
            >
              →
            </button>
            <button
              className="secondary"
              onClick={() => {
                if (confirm("Excluir trabalho?")) {
                  edit(undefined);
                  save("/portfolio/" + w.id, undefined, "DELETE");
                }
              }}
            >
              Excluir
            </button>
          </div>
        )}
      />
    </>
  );
}
export function Areas({ p, save }: Props) {
  const [a, edit] = useState<Area>();
  const [place, choose] = useState<Place>();
  const [radius, set] = useState(10);
  const [q, query] = useState("");
  const [results, show] = useState<Place[]>([]);
  const [message, say] = useState("");
  useEffect(() => {
    if (q.trim().length < 3) {
      show([]);
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(
      () =>
        api<Place[]>(
          "/location/search?q=" + encodeURIComponent(q.trim()),
          "GET",
          undefined,
          true,
          ctrl.signal,
        )
          .then((rows) => {
            if (!ctrl.signal.aborted) {
              show(rows);
              say(rows.length ? "" : "Nenhum local encontrado.");
            }
          })
          .catch(() => {
            if (!ctrl.signal.aborted)
              say("Busca indisponível. Selecione no mapa.");
          }),
      450,
    );
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [q]);
  function change(row?: Area) {
    edit(row);
    set(row?.radiusKm || 10);
    choose(row ? { ...row, label: row.city } : undefined);
    query("");
    say("");
  }
  return (
    <>
      <div className="card geo">
        <p>
          Escolha um centro comercial aproximado. Evite usar sua residência.
        </p>
        <input
          type="search"
          aria-label="Buscar centro comercial"
          placeholder="Buscar bairro ou cidade"
          value={q}
          onChange={(e) => query(e.target.value)}
        />
        {results.map((r, i) => (
          <button
            className="secondary"
            key={i}
            onClick={() => {
              choose(r);
              query("");
              say("");
            }}
          >
            {r.label}
          </button>
        ))}
        <Suspense fallback="Carregando mapa…">
          <MapView
            place={place}
            radius={radius}
            items={[]}
            selected=""
            select={() => {}}
            choose={choose}
            onLocate={() => choose(place ? { ...place } : undefined)}
            locating={false}
            coverage
          />
        </Suspense>
        <small>{place?.label || "Mova o mapa para escolher o centro."}</small>
        <form
          className="prGrid"
          key={a?.id || "new"}
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            if (!place) return say("Selecione o centro comercial no mapa.");
            const d = Object.fromEntries(new FormData(form));
            if (
              await save(
                "/service-areas" + (a ? "/" + a.id : ""),
                {
                  ...d,
                  state: String(d.state).toUpperCase(),
                  radiusKm: radius,
                  latitude: +place.latitude.toFixed(3),
                  longitude: +place.longitude.toFixed(3),
                },
                a ? "PATCH" : "POST",
              )
            ) {
              change();
              form.reset();
            }
          }}
        >
          <label>
            Cidade
            <input name="city" required minLength={2} defaultValue={a?.city} />
          </label>
          <label>
            UF
            <input
              name="state"
              required
              maxLength={2}
              minLength={2}
              defaultValue={a?.state}
            />
          </label>
          <label>
            Raio
            <select value={radius} onChange={(e) => set(+e.target.value)}>
              {radii.map((n) => (
                <option value={n} key={n}>
                  {n} km
                </option>
              ))}
            </select>
          </label>
          <button>{a ? "Salvar região" : "Adicionar região"}</button>
          {a && (
            <button
              type="button"
              className="secondary"
              onClick={() => change()}
            >
              Cancelar
            </button>
          )}
        </form>
        <p role="status">{message}</p>
      </div>
      {!p.areas.length && <p>Nenhuma região cadastrada.</p>}
      {p.areas.map((r) => (
        <div className="card prRow" key={r.id}>
          <strong>
            {r.city} · {r.state} · {r.radiusKm} km
          </strong>
          <button onClick={() => change(r)}>Ver e editar</button>
          <button
            className="secondary"
            onClick={() =>
              save("/service-areas/" + r.id, { isActive: !r.isActive })
            }
          >
            {r.isActive ? "Desativar" : "Ativar"}
          </button>
          <button
            className="secondary"
            onClick={() => {
              if (confirm("Remover região?")) {
                change();
                save("/service-areas/" + r.id, undefined, "DELETE");
              }
            }}
          >
            Remover
          </button>
        </div>
      ))}
    </>
  );
}
