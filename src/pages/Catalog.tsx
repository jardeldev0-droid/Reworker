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
  const { categories } = useAccount();
  const [params, setParams] = useSearchParams();
  const { id } = useParams();
  const cat = params.get("category");
  const q = (params.get("q") || "").toLowerCase();
  const [people, setPeople] = useState<PublicProfile[]>();
  const [error, setError] = useState("");
  useEffect(() => {
    if (!services && (id || !params.has("nearby")))
      professionalService
        .list()
        .then(setPeople)
        .catch((e) => setError(e.message));
  }, [services, params, id]);
  const list = people?.filter((p) => {
    if (id) return p.id === id;
    return p.professional_services.some(
      (s) =>
        (!cat || s.category_id === cat) &&
        (
          p.users.name +
          " " +
          categories.find((c) => c.id === s.category_id)?.name
        )
          .toLowerCase()
          .includes(q),
    );
  });
  if (!services && !id && params.has("nearby"))
    return <Dashboard catalog category={cat || ""} />;
  return (
    <>
      {!services && !id && (
        <Link
          className="button"
          to={"?nearby=1" + (cat ? "&category=" + encodeURIComponent(cat) : "")}
        >
          Buscar por proximidade
        </Link>
      )}
      {!services && <h1>{id ? "Perfil profissional" : "Profissionais"}</h1>}
      {id ? (
        <Link to="/profissionais">Voltar ao catálogo</Link>
      ) : services ? (
        <ServicePicker
          categories={categories}
          selected={cat || ""}
          onSelect={(category) => setParams(category ? { category } : {})}
        />
      ) : (
        <div className="tabs">
          {[{ id: "", name: "Todos" }, ...categories].map((c) => (
            <button
              key={c.id}
              className={(cat || "") === c.id ? "" : "secondary"}
              onClick={() => setParams(c.id ? { category: c.id } : {})}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}
      {services ? (
        <div className="catalog">
          {categories
            .filter((c) => !cat || c.id === cat)
            .map((c) => (
              <CategoryCard key={c.id} c={c} />
            ))}
        </div>
      ) : error ? (
        <p role="alert">{error}</p>
      ) : !list ? (
        <p>Carregando…</p>
      ) : list.length ? (
        list.map((p) => (
          <Card key={p.id}>
            <div className="professional">
              <Avatar name={p.users.name} />
              <div className="grow">
                <strong>{p.users.name}</strong>
                <small>
                  {categories
                    .filter((c) =>
                      p.professional_services.some(
                        (s) => s.category_id === c.id,
                      ),
                    )
                    .map((c) => c.name)
                    .join(" · ")}
                </small>
              </div>
              <span>
                {
                  {
                    AVAILABLE: "Disponível",
                    BUSY: "Ocupado",
                    OFFLINE: "Offline",
                  }[p.availability_status]
                }
              </span>
              {!id && <Link to={"/profissionais/" + p.id}>Perfil</Link>}
            </div>
            {id && (
              <>
                <p>{p.bio || "Sem apresentação."}</p>
                <small>
                  {p.verification_status === "VERIFIED"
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
    </>
  );
}
