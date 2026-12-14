import { useState } from "react";
import { Link } from "react-router-dom";
import { ProfessionalMap } from "../components/ProfessionalMap";
import { useAccount } from "../layouts/MainLayout";
import { categories as demoCategories, professionals, requests } from "../mocks/data";
import { Card, EmptyState } from "../components/ui";
import { NearbyProfessional } from "../components/professionals/NearbyProfessional";
import { RecentRequest } from "../components/RecentRequest";
export function Dashboard() {
  const [category, setCategory] = useState("");
  const [when, setWhen] = useState("Agora");
  const { categories } = useAccount();
  const selected = categories.find(c => c.id === category)?.name;
  const list = professionals.filter(
    (p) =>
      (!category || demoCategories.find(c => c.id === p.categoryId)?.name === selected) &&
      (when !== "Agora" || p.available),
  );
  return (
    <>
      <div className="topgrid">
        <Card>
          <ProfessionalMap list={list} />
        </Card>
        <Card>
          <h3>Filtro de profissionais</h3>
          <label className="field">
            Categoria
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">Todas as categorias</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <p>Disponibilidade</p>
          <div className="tabs">
            {["Agora", "Hoje", "Esta semana"].map((v) => (
              <button
                key={v}
                className={v === when ? "" : "secondary"}
                onClick={() => setWhen(v)}
              >
                {v}
              </button>
            ))}
          </div>
        </Card>
      </div>
      <div className="bottomgrid">
        <Card>
          <div className="sectionhead">
            <h3>Profissionais próximos</h3>
            <Link to="/profissionais">Ver todos</Link>
          </div>
          <small>{list.length} profissionais demonstrativos</small>
          {list.length ? (
            list.map((p) => <NearbyProfessional key={p.id} p={p} />)
          ) : (
            <EmptyState>Nenhum profissional encontrado.</EmptyState>
          )}
        </Card>
        <Card>
          <h3>Solicitações recentes</h3><small>Exemplos demonstrativos</small>
          <div className="recent-requests">
            {requests.map((r) => <RecentRequest key={r.id} request={r} />)}
          </div>
          <Link to="/agenda">Ver todas as solicitações</Link>
        </Card>
      </div>
    </>
  );
}
