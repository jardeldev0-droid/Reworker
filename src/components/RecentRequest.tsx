import { ChevronRight, Wrench } from "lucide-react";
import { Link } from "react-router-dom";
import { labels, stamp, money, type Row } from "../services/requestService";
import "./RecentRequest.css";
export function RecentRequest({
  request: r,
  base,
}: {
  request: Row;
  base: string;
}) {
  return (
    <details className="recent-request">
      <summary>
        <span className="request-icon">
          <Wrench />
        </span>
        <span className="request-info">
          <strong>{r.title}</strong>
          <small>
            {r.category} · {r.peer}
          </small>
          <small>
            {r.starts_at ? "Atendimento" : "Solicitado em"}{" "}
            {stamp(r.starts_at || r.created_at)}
          </small>
        </span>
        <span className="request-status">{labels[r.status]}</span>
        <ChevronRight className="request-arrow" size={18} />
      </summary>
      <div className="request-details">
        <span>
          {r.region} · {r.description}
          {r.day &&
            " · Preferência " +
              r.day.split("-").reverse().join("/") +
              " " +
              (r.preferred_period || "")}
          {r.total && " · Orçamento " + money(r.total)}
        </span>
        <Link to={base + "/" + r.id}>Ver detalhes</Link>
      </div>
    </details>
  );
}
