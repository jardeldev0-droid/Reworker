import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bell, Archive, Check } from "lucide-react";
import { api, base } from "../../services/api";
import "./communication.css";

type Notice = {
  id: string;
  seq: string;
  title: string;
  type: string;
  body: string;
  created_at: string;
  read_at: string | null;
  resource_id: string;
};
type Pref = Record<string, boolean>;
const Context = createContext({
  enabled: false,
  bookingsEnabled: false,
  accessError: "",
  loading: true,
  error: false,
  status: "Conectando",
  version: 0,
  typing: "",
  sendTyping: (...args: [string, boolean]): void => {
    void args;
  },
  sync: () => {},
  notices: [] as Notice[],
  count: 0,
  prefs: {} as Pref,
});
export const useRealtime = () => useContext(Context);
export function useResource<T>(url: string, version: number) {
  const [state, set] = useState<{ url: string; data?: T; error?: string }>({
    url: "",
  });
  useEffect(() => {
    if (!url) return;
    const ctrl = new AbortController();
    api<T>(url, "GET", undefined, true, ctrl.signal)
      .then((data) => {
        if (!ctrl.signal.aborted) set({ url, data });
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) set({ url, error: e.message });
      });
    return () => ctrl.abort();
  }, [url, version]);
  return state.url === url ? state : { data: undefined, error: undefined };
}
const empty: Notice[] = [];
export function Communication({ children }: { children: ReactNode }) {
  const [version, bump] = useState(0);
  const [status, setStatus] = useState("Conectando");
  const [typing, setTyping] = useState("");
  const socket = useRef<WebSocket | null>(null);
  const sync = useCallback(() => bump((n) => n + 1), []);
  const access = useResource<{ enabled: boolean; bookingsEnabled?: boolean }>(
    "/communication",
    0,
  );
  const enabled = !!access.data?.enabled;
  const recent = useResource<Notice[]>(
    enabled ? "/notifications" : "",
    version,
  );
  const total = useResource<{ count: number }>(
    enabled ? "/notifications/unread-count" : "",
    version,
  );
  const prefs = useResource<Pref>(
    enabled ? "/notifications/preferences" : "",
    version,
  ).data;
  const previous = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!prefs || !recent.data) return;
    const top = recent.data[0];
    if (
      top &&
      !top.read_at &&
      previous.current !== undefined &&
      previous.current !== top.id &&
      document.hidden &&
      prefs.browser &&
      "Notification" in window &&
      Notification.permission === "granted"
    ) {
      try {
        new Notification("Reworker", {
          body: "Você tem uma nova notificação.",
          tag: top.id,
        });
      } catch {
        /* Browser without desktop notifications */
      }
    }
    previous.current = top?.id ?? null;
  }, [recent.data, prefs]);
  useEffect(() => {
    if (!enabled) return;
    let stopped = false,
      delay = 1000,
      live = false,
      retry = 0,
      expire = 0,
      refresh = 0;
    const seen = new Set<string>();
    function reconnect() {
      if (stopped) return;
      live = false;
      setStatus(navigator.onLine ? "Reconectando" : "Sem conexão");
      retry = window.setTimeout(connect, delay);
      delay = Math.min(30000, delay * 2);
    }
    async function connect() {
      if (stopped || socket.current) return;
      try {
        if (!navigator.onLine) return reconnect();
        const ok = await api<{ enabled: boolean }>("/communication");
        if (stopped) return;
        if (!ok.enabled) {
          location.reload();
          return;
        }
        const url = new URL(base + "/live", location.href);
        url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
        const ws = new WebSocket(url);
        socket.current = ws;
        ws.onclose = () => {
          socket.current = null;
          reconnect();
        };
        ws.onopen = () => {
          delay = 1000;
          sync();
        };
        ws.onmessage = (e) => {
          const data = JSON.parse(e.data);
          if ("live" in data) {
            live = data.live;
            setStatus(live ? "Conectado" : "Sincronização alternativa");
            sync();
            return;
          }
          if (seen.has(data.id)) return;
          seen.add(data.id);
          if (seen.size > 300) seen.delete(seen.values().next().value!);
          if ("typing" in data) {
            setTyping(data.typing ? data.conversation : "");
            clearTimeout(expire);
            expire = window.setTimeout(() => setTyping(""), 3500);
          } else {
            clearTimeout(refresh);
            refresh = window.setTimeout(sync, 150);
          }
        };
      } catch {
        reconnect();
      }
    }
    function focus() {
      if (!document.hidden) sync();
    }
    function offline() {
      setStatus("Sem conexão");
      socket.current?.close();
    }
    const fallback = setInterval(() => {
      if (!live && navigator.onLine && !document.hidden) sync();
    }, 20000);
    window.addEventListener("offline", offline);
    window.addEventListener("online", sync);
    document.addEventListener("visibilitychange", focus);
    connect();
    return () => {
      stopped = true;
      clearTimeout(refresh);
      clearTimeout(retry);
      clearTimeout(expire);
      clearInterval(fallback);
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", sync);
      document.removeEventListener("visibilitychange", focus);
      if (socket.current) {
        socket.current.onclose = null;
        socket.current.close();
        socket.current = null;
      }
    };
  }, [enabled, sync]);
  const sendTyping = useCallback((conversation: string, typing: boolean) => {
    if (socket.current?.readyState === 1)
      socket.current.send(JSON.stringify({ conversation, typing }));
  }, []);
  return (
    <Context.Provider
      value={{
        enabled,
        bookingsEnabled: access.data?.bookingsEnabled === true,
        accessError: access.error || "",
        loading: !access.data && !access.error,
        error: !!access.error || !!recent.error,
        status,
        version,
        typing,
        sync,
        sendTyping,
        notices: recent.data ?? empty,
        count: total.data?.count ?? 0,
        prefs: prefs ?? {},
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function NotificationBell() {
  const { count, notices } = useRealtime();
  const [open, toggle] = useState(false);
  return (
    <div
      className="rwbell"
      onKeyDown={(e) => {
        if (e.key === "Escape") toggle(false);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) toggle(false);
      }}
    >
      <button
        className="secondary"
        aria-expanded={open}
        aria-label={"Notificações, " + count + " não lidas"}
        onClick={() => toggle(!open)}
      >
        <Bell size={19} />
        {count > 0 && <b>{count}</b>}
      </button>
      {open && (
        <div className="card rwmenu">
          <h3>Notificações</h3>
          <NotificationList
            rows={notices.slice(0, 4)}
            close={() => toggle(false)}
          />
          <Link to="/notificacoes" onClick={() => toggle(false)}>
            Ver todas
          </Link>
        </div>
      )}
    </div>
  );
}
export function NotificationList({
  rows,
  close,
}: {
  rows: Notice[];
  close?: () => void;
}) {
  const { sync, error } = useRealtime();
  const nav = useNavigate();
  const [failed, set] = useState(false);
  async function update(n: Notice, action: string) {
    try {
      await api("/notifications/" + n.id + "/" + action, "POST");
      sync();
      if (action === "read") {
        close?.();
        nav("/conversas?id=" + encodeURIComponent(n.resource_id));
      }
    } catch {
      set(true);
    }
  }
  return (
    <>
      {(error || failed) && (
        <p role="alert">Falha ao atualizar notificações.</p>
      )}
      {!rows.length && !error && <p>Nenhuma notificação.</p>}
      {rows.map((n) => (
        <div className="rwrow" key={n.id}>
          <button
            className="secondary rwchoice"
            onClick={() => update(n, "read")}
          >
            <span>
              {!n.read_at && "● "}
              {n.title}
              <small>
                {n.body} · {new Date(n.created_at).toLocaleString("pt-BR")}
              </small>
            </span>
          </button>
          {!close && (
            <button
              className="secondary"
              aria-label="Arquivar notificação"
              onClick={() => update(n, "archive")}
            >
              <Archive size={16} />
            </button>
          )}
        </div>
      ))}
    </>
  );
}
const labels: Record<string, string> = {
  messages: "Mensagens",
  requests: "Solicitações",
  quotes: "Orçamentos",
  bookings: "Agendamentos",
  reminders: "Lembretes",
  browser: "Avisos do navegador",
};
export function Notifications() {
  const { enabled, prefs, sync, version, notices } = useRealtime();
  const [filter, set] = useState("");
  const [error, fail] = useState("");
  const [pages, more] = useState(1);
  const [rows, show] = useState<Notice[]>([]);
  useEffect(() => {
    if (!enabled) return;
    const ctrl = new AbortController();
    async function fetchPages() {
      const data = [...notices];
      for (let i = 1; i < pages && data.length === 40 * i; i++)
        data.push(
          ...(await api<Notice[]>(
            "/notifications?before=" + data.at(-1)!.seq,
            "GET",
            undefined,
            true,
            ctrl.signal,
          )),
        );
      if (!ctrl.signal.aborted) show(data);
    }
    fetchPages().catch(() => {
      if (!ctrl.signal.aborted) fail("Falha ao carregar.");
    });
    return () => ctrl.abort();
  }, [pages, version, enabled, notices]);
  async function update(k?: string) {
    try {
      const on = !(prefs[k || ""] ?? k !== "browser");
      if (k === "browser" && on) {
        if (
          !("Notification" in window) ||
          Notification.permission === "denied" ||
          (Notification.permission === "default" &&
            (await Notification.requestPermission()) !== "granted")
        )
          throw Error("Verifique as permissões do navegador.");
      }
      if (k) await api("/notifications/preferences", "PATCH", { [k]: on });
      else await api("/notifications/read-all", "POST");
      fail("");
      sync();
    } catch (e) {
      fail((e as Error).message);
    }
  }
  return (
    <>
      <h1>Notificações</h1>
      {enabled && (
        <>
          <details className="card">
            <summary>Preferências</summary>
            <p>Avisos essenciais sobre serviços ativos permanecem ligados.</p>
            {Object.entries(labels).map(([k, v]) => (
              <label className="checkrow" key={k}>
                {v}
                <input
                  type="checkbox"
                  checked={prefs[k] ?? k !== "browser"}
                  onChange={() => update(k)}
                />
              </label>
            ))}
          </details>
          <div className="rwrow">
            <select
              aria-label="Categoria"
              value={filter}
              onChange={(e) => set(e.target.value)}
            >
              {Object.entries({
                "": "Todas",
                NEW: "Mensagens",
                REQUEST: "Solicitações",
                QUOTE: "Orçamentos",
                BOOKING: "Agenda",
                SERVICE: "Serviços",
                SYSTEM: "Sistema",
              }).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <button onClick={() => update()}>
              <Check />
              Marcar todas como lidas
            </button>
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <NotificationList rows={rows.filter((n) => n.type.startsWith(filter))} />
      {rows.length === 40 * pages && (
        <button onClick={() => more(pages + 1)}>Carregar mais</button>
      )}
    </>
  );
}
