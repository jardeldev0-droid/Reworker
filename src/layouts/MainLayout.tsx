import { useState, useEffect } from "react";
import {
  Navigate,
  useLocation,
  Outlet,
  useOutletContext,
  useNavigate,
} from "react-router-dom";
import { Sidebar } from "../components/layout/Sidebar";
import { Header } from "../components/layout/Header";
import { authService, type Account } from "../services/authService";
import { categoryService } from "../services/categoryService";
import type { Category } from "../types";

import { Communication } from "../components/chat/Communication";
export function useAccount() {
  return useOutletContext<{
    user: Account;
    setUser: (u: Account) => void;
    categories: Category[];
  }>();
}

export function MainLayout() {
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState<Account>();
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState("");
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    let active = true;
    async function load() {
      const account = await authService.me();
      const list = await categoryService.list();
      if (active) {
        setUser(account);
        setCategories(list);
      }
    }
    load().catch((e) => {
      if (active) setError(e.message);
    });
    return () => {
      active = false;
    };
  }, []);
  async function logout() {
    try {
      await authService.logout();
      navigate("/login", { replace: true });
    } catch {
      setError("Não foi possível sair. Tente novamente.");
    }
  }
  if (error)
    return (
      <main>
        <p role="alert">{error}</p>
        <button onClick={() => window.location.reload()}>Tentar novamente</button>
      </main>
    );
  if (!user) return <main role="status">Carregando sua conta…</main>;
  const professional = user.role === "PROFESSIONAL";
  if (professional && ["/dashboard", "/agenda"].includes(location.pathname))
    return (
      <Navigate
        replace
        to={
          location.pathname === "/agenda"
            ? "/professional/calendar"
            : "/professional/dashboard"
        }
      />
    );
  return (
    <div className="shell">
      <Sidebar
        professional={professional}
        open={open}
        onNavigate={() => setOpen(false)}
        name={user.name}
        logout={logout}
        photo={user.avatar_url}
        onPhoto={(avatar_url) =>
          setUser((current) => current && { ...current, avatar_url })
        }
      />
      <main>
        <Communication key={user.id}>
          <Header professional={professional} onMenu={() => setOpen(!open)} />
          <Outlet context={{ user, setUser, categories }} />
        </Communication>
      </main>
    </div>
  );
}
