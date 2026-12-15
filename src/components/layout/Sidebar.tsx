import { NavLink } from "react-router-dom";
import {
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
  ["Agenda", "/agenda", CalendarDays],
  ["Conversas", "/conversas", Send],
  ["Configurações", "/configuracoes", Settings],
] as const;
export function Sidebar({
  open,
  onNavigate,
  name,
  photo,
  onPhoto,
  logout,
}: {
  open: boolean;
  name: string;
  photo: string | null;
  onPhoto: (photo: string) => void;
  logout: () => void;
  onNavigate: () => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [broken, setBroken] = useState(false);
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
  async function upload(file: File) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) {
      setError("Escolha um JPG, PNG ou WebP de até 10 MB.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const image = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 128;
      const size = Math.min(image.width, image.height);
      canvas.getContext("2d")!.drawImage(image, (image.width - size) / 2,
        (image.height - size) / 2, size, size, 0, 0, 128, 128);
      image.close();
      let next = canvas.toDataURL("image/jpeg", 0.85);
      if (next.length > 15000) next = canvas.toDataURL("image/jpeg", 0.5);
      await authService.setAvatar(next);
      setBroken(false);
      onPhoto(next);
    } catch {
      setError("Não foi possível salvar a foto. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <aside className={"sidebar " + (open ? "open" : "")}>
      <img className="symbol" src="/logos/symbol.webp" alt="Reworker" />
      <nav>
        {links.map(([label, to, Icon]) => (
          <NavLink onClick={onNavigate} key={to} to={to}>
            <Icon size={19} />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="sidebottom">
        {error && <p role="alert">{error}</p>}
        <input hidden ref={picker} type="file" accept="image/jpeg,image/png,image/webp"
          onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void upload(file);
          }} />
        <div className="account-row">
          <button className="account-photo" title="Alterar foto de perfil" aria-label="Alterar foto de perfil"
            disabled={saving} aria-busy={saving} onClick={() => picker.current?.click()}>
            {photo && !broken ? <img src={photo} alt="" onError={() => setBroken(true)} /> : initials}
            <Camera size={16} aria-hidden />
          </button>
          <strong title={name}>{saving ? "Salvando…" : name}</strong>
          <button title="Sair" aria-label="Sair" onClick={logout}>
            <LogOut size={19} />
          </button>
        </div>
      </div>
    </aside>
  );
}
