import { demo } from "../../services/demo";
import { Link as DemoLink } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Menu } from "lucide-react";
import { NotificationBell } from "../chat/Communication";
export function SearchBar() {
  const ref = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const navigate = useNavigate();
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, []);
  return (
    <form
      className="search"
      onSubmit={(e) => {
        e.preventDefault();
        navigate("/profissionais?q=" + encodeURIComponent(q));
      }}
    >
      <Search size={18} />
      <input
        ref={ref}
        aria-label="Pesquisar"
        placeholder="Buscar serviço, profissional ou problema..."
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <kbd>Ctrl K</kbd>
    </form>
  );
}
export function Header({
  onMenu,
  professional,
}: {
  professional?: boolean;
  onMenu: () => void;
}) {
  return (
    <header>
      <button className="mobile" aria-label="Abrir menu" onClick={onMenu}>
        <Menu />
      </button>
      {professional ? (
        <strong style={{ marginRight: "auto" }}>Área profissional</strong>
      ) : (
        <SearchBar />
      )}
      {demo ? (
        <DemoLink className="rw-bell" to="/notificacoes">
          Avisos
        </DemoLink>
      ) : (
        <NotificationBell />
      )}
    </header>
  );
}
