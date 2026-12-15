import { Link, useParams } from "react-router-dom";
import { Card, EmptyState } from "../components/ui";
import { professionals } from "../mocks/data";
export function Placeholder({ title }: { title: string }) {
  const { id } = useParams();
  const p = professionals.find((p) => p.id === id);
  return (
    <>
      <h1>{title}</h1>
      <Card>
        <EmptyState>
          {p && <h3>{p.name}</h3>}Funcionalidade em desenvolvimento.
        </EmptyState>
        <Link to="/dashboard">Voltar ao dashboard</Link>
      </Card>
    </>
  );
}
