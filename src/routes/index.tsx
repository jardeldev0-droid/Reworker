import { SchoolDirectory } from "../pages/SchoolDirectory";
import { demo } from "../services/demo";
import { School } from "../pages/School";
import { Requests } from "../pages/Requests";
import { lazy, Suspense } from "react";
const Professional = lazy(() => import("../pages/professional/Professional"));
import { Routes, Route, Navigate } from "react-router-dom";
import { MainLayout } from "../layouts/MainLayout";
import { AuthLayout } from "../layouts/AuthLayout";
import { Auth } from "../pages/Auth";
import { Dashboard } from "../pages/Dashboard";
import { Catalog } from "../pages/Catalog";
import { Settings } from "../pages/Settings";
import { Conversations } from "../pages/Conversations";
import { Placeholder } from "../pages/Placeholder";
import { Notifications } from "../components/chat/Communication";
export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<Auth key="login" mode="login" />} />
        <Route
          path="/cadastro"
          element={<Auth key="register" mode="register" />}
        />
        <Route
          path="/recuperar-senha"
          element={<Auth key="recover" mode="recover" />}
        />
      </Route>
      <Route element={<MainLayout />}>
        <Route
          path="/professional/:section"
          element={
            <Suspense fallback="Carregando…">
              <Professional />
            </Suspense>
          }
        />
        <Route
          path="/dashboard"
          element={demo ? <SchoolDirectory /> : <Dashboard />}
        />
        <Route
          path="/servicos"
          element={demo ? <SchoolDirectory /> : <Catalog services />}
        />
        <Route
          path="/profissionais"
          element={demo ? <SchoolDirectory /> : <Catalog />}
        />
        <Route
          path="/profissionais/:id"
          element={demo ? <SchoolDirectory /> : <Catalog />}
        />
        {[
          "/solicitar-servico",
          "/solicitar-servico/:id",
          "/agenda",
          "/solicitacoes",
          "/solicitacoes/:id",
          "/historico",
          "/professional/requests",
          "/professional/requests/:id",
          "/professional/history",
        ].map((path) => (
          <Route
            key={path}
            path={path}
            element={demo ? <School /> : <Requests />}
          />
        ))}
        <Route
          path="/notificacoes"
          element={demo ? <School /> : <Notifications />}
        />
        <Route
          path="/conversas"
          element={demo ? <School /> : <Conversations />}
        />
        <Route path="/configuracoes" element={<Settings />} />
        <Route
          path="*"
          element={<Placeholder title="404 — Página não encontrada" />}
        />
      </Route>
    </Routes>
  );
}
