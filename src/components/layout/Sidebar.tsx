import {demo} from "../../services/demo";
﻿import { NavLink } from "react-router-dom";
import {
  Bell,
  Trash2,
  ChevronUp,
  ChevronRight,
  Image,
  MapPin,
  UserRound,
  Clock,
  House,
  Wrench,
  Users,
  CalendarDays,
  Send,
  Settings,
  LogOut,
  Camera,
} from "lucide-react";
import { useRef, useState } from "react";
import { authService } from "../../services/authService";
import "./Sidebar.css";
const links = [
  ["Dashboard", "/dashboard", House],
  ["Serviços", "/servicos", Wrench],
  ["Profissionais", "/profissionais", Users],
  ["Solicitações", "/solicitacoes", Clock],
  ["Agenda", "/agenda", CalendarDays],
  ["Conversas", "/conversas", Send],
  ["Configurações", "/configuracoes", Settings],
] as const;
const professionalLinks = [
  ["Início", "/professional/dashboard", House],
  ["Meus serviços", "/professional/services", Wrench],
  ["Solicitações", "/professional/requests", Wrench],
  ["Agenda", "/professional/calendar", CalendarDays],
  ["Disponibilidade", "/professional/availability", Clock],
  ["Portfólio", "/professional/portfolio", Image],
  ["Regiões", "/professional/service-areas", MapPin],
  ["Mensagens", "/conversas", Send],
  ["Notificações", "/notificacoes", Bell],
  ["Meu perfil", "/professional/profile", UserRound],
  ["Configurações", "/configuracoes", Settings],
] as const;
export function Sidebar({
  professional,
  open,
  onNavigate,
  name,
  photo,
  onPhoto,
  logout,
}: {
  professional?: boolean;
  open: boolean;
  name: string;
  photo: string | null;
  onPhoto: (photo: string | null) => void;
  logout: () => void;
  onNavigate: () => void;
}) {
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [broken, setBroken] = useState(false);
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  async function upload(file: File) {
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 5 * 1024 * 1024
    ) {
      setError("Escolha um JPG, PNG ou WebP de até 5 MB.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await authService.setAvatar(file);
      const account = await authService.me();
      setBroken(false);
      onPhoto(account.avatar_url);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Erro ao salvar a foto.");
    } finally {
      setSaving(false);
    }
  }
  async function removePhoto() {
    setSaving(true);
    setError("");
    try {
      await authService.removeAvatar();
      onPhoto(null);
      setBroken(false);
    } catch {
      setError("Não foi possível remover a foto. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <aside className={"sidebar " + (open ? "open" : "")}>
      <img className="symbol" src="/logos/symbol.webp" alt="Reworker" />
      <nav className={professional ? "prNav" : ""}>
        {(professional ? professionalLinks : links).map(([label, to, Icon]) => (
          <NavLink onClick={onNavigate} key={to} to={to}>
            <Icon size={19} />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="sidebottom">
        {error && <p role="alert">{error}</p>}
        <input
          hidden
          ref={picker}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void upload(file);
          }}
        />
        {professional ? (
          <div className="account-row">
            <button
              className="account-photo"
              title="Alterar foto de perfil"
              aria-label="Alterar foto de perfil"
              disabled={saving}
              aria-busy={saving}
              onClick={() => picker.current?.click()}
            >
              {photo && !broken ? (
                <img src={photo} alt="" onError={() => setBroken(true)} />
              ) : (
                initials
              )}
              <Camera size={16} aria-hidden />
            </button>
            <strong title={name}>{saving ? "Salvando…" : name}</strong>
            <button title="Sair" aria-label="Sair" onClick={logout}>
              <LogOut size={19} />
            </button>

          </div>
        ) : (
          <>
            <button
              ref={trigger}
              className="client-account"
              popoverTarget="client-options"
              title={name}
              disabled={saving}
            >
              <span className="client-avatar">
                {photo && !broken ? (
                  <img src={photo} alt="" onError={() => setBroken(true)} />
                ) : initials}
              </span>
              <strong>{saving ? "Salvando..." : name}</strong>
              <ChevronUp size={17} />
            </button>
            <div
              id="client-options"
              className="client-options"
              ref={menu}
              popover="auto"
              onBeforeToggle={(event) => {
                const rect = trigger.current?.getBoundingClientRect();
                if (!rect) return;
                const style = event.currentTarget.style;
                style.left = Math.max(8, Math.min(rect.left, window.innerWidth - 268)) + "px";
                style.bottom = window.innerHeight - rect.top + 8 + "px";
                style.maxHeight = Math.max(0, rect.top - 16) + "px";
              }}
              onClick={() => menu.current?.hidePopover()}
            >
              <div className="client-summary">
                <span className="client-avatar">
                  {photo && !broken ? <img src={photo} alt="" /> : initials}
                </span>
                <div><strong title={name}>{name}</strong><small>Cliente</small></div>
              </div>
              {!demo && <button onClick={() => picker.current?.click()}>
                <Camera size={18} /> {photo ? "Alterar foto" : "Adicionar foto"}
              </button>}
              {photo && (
                <button onClick={removePhoto}>
                  <Trash2 size={18} /> Remover foto
                </button>
              )}
              <NavLink to="/configuracoes" onClick={onNavigate}>
                <Settings size={18} /> Configurações
              </NavLink>
              <hr />
              <button onClick={logout}>
                <LogOut size={18} /> Sair
                <ChevronRight size={15} style={{ marginLeft: "auto" }} />
              </button>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
