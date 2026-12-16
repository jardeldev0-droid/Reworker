import { ProfessionalMetrics } from "../Requests";
import { useRealtime, useResource } from "../../components/chat/Communication";
import { useEffect } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowUpRight,
  CalendarDays,
  Camera,
  Clock,
  MapPin,
  MessageCircle,
  UserRound,
  Wrench,
} from "lucide-react";
import { useAccount } from "../../layouts/MainLayout";
import { Availability, Calendar } from "./Agenda";
import { Areas, Gallery, Portfolio, Profile, Services } from "./Editors";
import { home, money, statuses, type Props, usePanel } from "./model";
import "./panel.css";

const steps = [
  "Identificação",
  "Experiência",
  "Serviços",
  "Regiões",
  "Horários",
  "Portfólio",
  "Revisão",
];
const headings: Record<string, string> = {
  dashboard: "Visão geral",
  profile: "Meu perfil",
  onboarding: "Configurar perfil",
  services: "Meus serviços",
  availability: "Disponibilidade",
  calendar: "Agenda",
  portfolio: "Portfólio",
  "service-areas": "Regiões de atendimento",
};
function Review({ p, save }: Props) {
  const { user } = useAccount();
  return (
    <div className="card">
      <small>Prévia do perfil</small>
      <div className="prRow">
        {user.avatar_url && (
          <img className="prPhoto" src={user.avatar_url} alt="" />
        )}
        <h2>{p.display_name || "Nome de exibição pendente"}</h2>
      </div>
      <p>{p.bio}</p>
      {p.experience_years !== null && (
        <p>{p.experience_years} anos de experiência</p>
      )}
      <p>
        {p.areas
          .filter((a) => a.isActive)
          .map((a) => a.city + " · " + a.state)
          .join(", ")}
      </p>
      {p.services
        .filter((s) => s.is_active)
        .map((s) => (
          <p key={s.id}>
            <strong>{s.name}</strong> · {money(s)}
            <small>{s.description}</small>
          </p>
        ))}
      <Gallery works={p.portfolio} />
      <h3>{p.progress.state}</h3>
      <p>
        A solicitação será revisada. A contratação presencial ainda não está
        disponível.
      </p>
      {p.progress.pending.map((item) => (
        <p key={item.label}>
          <Link to={home + "onboarding?step=" + item.step}>{item.label}</Link>
        </p>
      ))}
      {p.is_published || p.progress.state === "Publicação pendente" ? (
        <button
          className="secondary"
          onClick={() => save("/unpublish", {}, "POST")}
        >
          Desativar perfil
        </button>
      ) : (
        <button
          disabled={!p.progress.ready || p.verification_status === "REJECTED"}
          onClick={() => save("/publish", {}, "POST")}
        >
          Solicitar publicação
        </button>
      )}
    </div>
  );
}
function Dashboard({ p, save }: Props) {
  const { user } = useAccount();
  const { enabled, version } = useRealtime();
  const stats = useResource<{ unread: number }>(
    enabled && version ? "/professionals/me/statistics" : "",
    version,
  );
  const unread = stats.data?.unread ?? p.unread;
  const links = [
    ["profile", "Editar perfil", UserRound],
    ["services", "Adicionar serviço", Wrench],
    ["availability", "Horários", Clock],
    ["portfolio", "Portfólio", Camera],
    ["calendar", "Consultar agenda", CalendarDays],
    ["service-areas", "Regiões", MapPin],
  ] as const;
  return (
    <>
      <div className="card prHero">
        <div>
          <small>
            {new Intl.DateTimeFormat("pt-BR", {
              weekday: "long",
              day: "numeric",
              month: "long",
              timeZone: "America/Recife",
            }).format(new Date())}
          </small>
          <div className="prRow">
            {user.avatar_url && (
              <img className="prPhoto" src={user.avatar_url} alt="" />
            )}
            <h1>Olá, {(p.display_name || user.name).split(" ")[0]}!</h1>
          </div>
          <p>
            {p.progress.state} · Verificação{" "}
            {
              {
                PENDING: "pendente",
                VERIFIED: "aprovada",
                REJECTED: "recusada",
              }[p.verification_status]
            }
          </p>
        </div>
        <label>
          Status de atendimento
          <select
            value={p.availability_status}
            onChange={(e) => save("/status", { status: e.target.value })}
          >
            {Object.entries(statuses).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="prStats">
        {(
          [
            [
              Wrench,
              "Serviços ativos",
              p.services.filter((s) => s.is_active).length,
              "services",
            ],
            [
              MapPin,
              "Regiões ativas",
              p.areas.filter((a) => a.isActive).length,
              "service-areas",
            ],
            [
              MessageCircle,
              unread == null ? "Chat em homologação" : "Mensagens não lidas",
              unread ?? "—",
              "messages",
            ],
          ] as const
        ).map(([Icon, label, n, path]) => {
          const Symbol = Icon as typeof Wrench;
          return (
            <Link className="card" key={String(path)} to={home + path}>
              <Symbol size={21} />
              <strong>{String(n)}</strong>
              {String(label)}
            </Link>
          );
        })}
      </div>
      <div className="prColumns">
        <div className="card">
          <div className="prRow">
            <h2>Seu perfil</h2>
            <strong>{p.progress.percent}%</strong>
          </div>
          <progress
            value={p.progress.percent}
            max={100}
            aria-label="Completude do perfil"
          />
          <p>
            {p.progress.pending[0]?.label || "Todos os campos preenchidos."}
          </p>
          <Link
            className="button"
            to={home + "onboarding?step=" + p.onboarding_step}
          >
            {p.onboarding_step === 7
              ? "Revisar perfil"
              : "Continuar configuração"}{" "}
            <ArrowUpRight size={16} />
          </Link>
        </div>
        <div className="card">
          <h2>Atalhos</h2>
          <div className="prShortcuts">
            {links.map(([path, label, Icon]) => (
              <Link key={path} to={home + path}>
                <Icon size={17} />
                {label}
              </Link>
            ))}
          </div>
        </div>
      </div>
      <div className="card">
        <h2>Atendimentos</h2>
        {p.bookingsEnabled ? (
          <ProfessionalMetrics />
        ) : (
          <p>Contratações em homologação.</p>
        )}
        <Link to={home + "calendar"}>Consultar horários de trabalho</Link>
      </div>
    </>
  );
}
function Workspace({ section }: { section: string }) {
  const { data: p, error, busy, notice, save, say, fail } = usePanel();
  const [params, go] = useSearchParams();
  const requested = Number(params.get("step"));
  const step =
    requested >= 1 && requested <= 7 && Number.isInteger(requested)
      ? requested
      : p?.onboarding_step || 1;
  useEffect(() => {
    say("");
    fail("");
  }, [section, step, say, fail]);
  if (!p)
    return error ? (
      <div role="alert">
        {error}{" "}
        <button onClick={() => location.reload()}>Tentar novamente</button>
      </div>
    ) : (
      <p role="status">Carregando área profissional…</p>
    );
  const props = { p, save };
  const flow = section === "onboarding";
  const part = flow
    ? [
        "",
        "profile",
        "profile",
        "services",
        "service-areas",
        "availability",
        "portfolio",
        "review",
      ][step]
    : section;
  async function move(n: number) {
    if (await save("", { onboarding_step: n })) {
      go({ step: String(n) });
      window.scrollTo(0, 0);
    }
  }
  return (
    <div className="proPanel">
      {section !== "dashboard" && (
        <div className="prRow">
          <h1>{headings[section]}</h1>
          {section === "calendar" && (
            <Link className="button" to={home + "availability"}>
              Editar horários
            </Link>
          )}
        </div>
      )}
      {flow && (
        <div className="card">
          <small>
            Passo {step} de 7 · Salve as alterações de cada formulário antes de
            avançar.
          </small>
          <progress value={step} max={7} aria-label="Etapas" />
          <div className="prRow">
            {steps.map((s, i) => (
              <button
                key={s}
                className={step === i + 1 ? "" : "secondary"}
                disabled={busy}
                aria-current={step === i + 1 ? "step" : undefined}
                onClick={() => move(i + 1)}
              >
                {i + 1}. {s}
              </button>
            ))}
          </div>
        </div>
      )}
      {(error || notice || busy) && (
        <div className="prFeedback" role={error ? "alert" : "status"}>
          {busy ? "Salvando…" : error || notice}
        </div>
      )}
      <fieldset disabled={busy} key={section + step}>
        {part === "dashboard" && <Dashboard {...props} />}
        {part === "profile" && <Profile {...props} step={flow ? step : 0} />}
        {part === "services" && <Services {...props} />}
        {part === "portfolio" && <Portfolio {...props} />}
        {part === "service-areas" && <Areas {...props} />}
        {part === "availability" && <Availability {...props} />}
        {part === "calendar" && <Calendar p={p} />}
        {(part === "review" || section === "profile") && <Review {...props} />}
        {flow && (
          <div className="prRow">
            {step > 1 && (
              <button className="secondary" onClick={() => move(step - 1)}>
                Voltar
              </button>
            )}
            <Link to={home + "dashboard"}>Continuar depois</Link>
            {step < 7 && (
              <button onClick={() => move(step + 1)}>Próximo passo</button>
            )}
          </div>
        )}
      </fieldset>
    </div>
  );
}
export default function Professional() {
  const { section = "dashboard" } = useParams();
  const { user } = useAccount();
  if (user.role !== "PROFESSIONAL") return <Navigate to="/dashboard" replace />;
  const shared: Record<string, string> = {
    messages: "/conversas",
    notifications: "/notificacoes",
    settings: "/configuracoes",
  };
  if (Object.hasOwn(shared, section))
    return <Navigate replace to={shared[section]} />;
  if (!Object.hasOwn(headings, section))
    return <Navigate to={home + "dashboard"} replace />;
  return <Workspace section={section} />;
}
