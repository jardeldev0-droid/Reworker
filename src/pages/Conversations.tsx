import { useEffect, useState, useRef, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ImagePlus,
  Send,
  Search,
  MoreHorizontal,
} from "lucide-react";
import { api } from "../services/api";
import { useAccount } from "../layouts/MainLayout";
import { LocalConversation } from "../components/chat/LocalConversation";
import { Avatar } from "../components/ui";
import { useRealtime, useResource } from "../components/chat/Communication";

type Thread = {
  id: string;
  peer: string;
  name: string;
  avatar_url: string;
  service: string;
  preview: string;
  created_at: string;
  status: string;
  unread: number;
  archived_at: string;
  muted: boolean;
  blocked: boolean;
  restricted: boolean;
  read_seq: string;
  delivered_seq: string;
};
type Message = {
  id: string;
  seq: string;
  sender_id: string;
  type: string;
  content: string;
  created_at: string;
  deleted_at: string;
  edited_at: string;
  reply: string;
};
const time = (s: string) =>
  new Date(s).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
const date = (s: string) => new Date(s).toLocaleDateString("pt-BR");
function Picture({ c }: { c: Thread }) {
  return c.avatar_url?.startsWith("data:image/") ||
    c.avatar_url?.startsWith(
      "https://ychtjkibkypfixcvymfn.supabase.co/storage/v1/object/sign/account-avatars/",
    ) ? (
    <img className="avatar" src={c.avatar_url} alt="" />
  ) : (
    <Avatar name={c.name} />
  );
}
function usePages<T extends { id: string }>(
  path: string,
  param: string,
  key: keyof T,
) {
  const { version } = useRealtime();
  const [pages, more] = useState(1);
  const [data, set] = useState<T[]>();
  const [error, fail] = useState(false);
  useEffect(() => {
    if (!path) return;
    const ctrl = new AbortController();
    async function fetchAll() {
      const rows: T[] = [];
      for (let i = 0; i < pages; i++) {
        const part = await api<T[]>(
          path + (i ? "?" + param + "=" + rows.at(-1)![key] : ""),
          "GET",
          undefined,
          true,
          ctrl.signal,
        );
        rows.push(...part);
        if (part.length < 40) break;
      }
      if (!ctrl.signal.aborted) {
        set(rows);
        fail(false);
      }
    }
    fetchAll().catch(() => {
      if (!ctrl.signal.aborted) fail(true);
    });
    return () => ctrl.abort();
  }, [path, param, key, pages, version]);
  return {
    data,
    error,
    next:
      data?.length === pages * 40 ? (
        <button className="secondary" onClick={() => more(pages + 1)}>
          Carregar mais
        </button>
      ) : null,
  };
}
export function Conversations() {
  const { enabled, loading, error, version, sync } = useRealtime();
  const [params, select] = useSearchParams();
  const id = params.get("id") || "";
  const [q, search] = useState("");
  const [archived, toggle] = useState(false);
  const list = usePages<Thread>(enabled ? "/conversations" : "", "after", "id");
  const current = useResource<Thread>(
    enabled && id ? "/conversations/" + encodeURIComponent(id) : "",
    version,
  );
  const rows = list.data?.filter(
    (c) =>
      !!c.archived_at === archived &&
      (c.name + " " + c.service).toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <>
      <h1>Conversas</h1>
      {loading ? (
        <p role="status">Carregando conversas…</p>
      ) : error || list.error ? (
        <p role="alert">
          Falha ao carregar.{" "}
          <button onClick={() => location.reload()}>Tentar novamente</button>
        </p>
      ) : !enabled ? (
        import.meta.env.DEV &&
        ["localhost", "127.0.0.1"].includes(location.hostname) ? (
          <LocalConversation />
        ) : (
          <div className="card">
            O chat ainda não está disponível para esta conta.
          </div>
        )
      ) : (
        <div className={"rwchat " + (id ? "selected" : "")}>
          <aside>
            <div className="rwrow">
              <Search size={18} />
              <input
                type="search"
                value={q}
                aria-label="Pesquisar conversas"
                placeholder="Nome ou serviço"
                onChange={(e) => search(e.target.value)}
              />
            </div>
            <button
              className="secondary"
              aria-pressed={archived}
              onClick={() => toggle(!archived)}
            >
              {archived ? "Ver ativas" : "Arquivadas"}
            </button>
            {!rows
              ? "Carregando…"
              : !rows.length
                ? "Nenhuma conversa."
                : rows.map((c) => (
                    <button
                      key={c.id}
                      className="rwchoice secondary"
                      aria-current={c.id === id}
                      onClick={() => select({ id: c.id })}
                    >
                      <Picture c={c} />
                      <span>
                        <strong>{c.name}</strong>
                        <small>
                          {c.service} ·{" "}
                          {c.status === "ACTIVE" ? "Ativa" : "Encerrada"}
                        </small>
                        <small>{c.preview}</small>
                      </span>
                      <span>
                        {c.created_at && time(c.created_at)}
                        {c.unread > 0 && <b className="badge">{c.unread}</b>}
                      </span>
                    </button>
                  ))}
            {list.next}
          </aside>
          {!id ? (
            <p>Selecione uma conversa.</p>
          ) : current.data ? (
            <Chat key={id} c={current.data} back={() => select({})} />
          ) : (
            <div>
              <button onClick={() => select({})}>Voltar</button>
              {current.error ? (
                <button onClick={sync}>
                  Conversa indisponível. Tentar novamente
                </button>
              ) : (
                "Carregando…"
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
function Attachment({ id }: { id: string }) {
  const [retry, bump] = useState(0);
  const { data, error } = useResource<string[]>(
    "/messages/" + id + "/attachments",
    retry,
  );
  const [failed, set] = useState(false);
  return error || failed ? (
    <button
      onClick={() => {
        set(false);
        bump(retry + 1);
      }}
    >
      Recarregar imagem
    </button>
  ) : (
    <>
      {data?.map((src) => (
        <img
          key={src}
          src={src}
          loading="lazy"
          alt="Anexo da conversa"
          onError={() => set(true)}
        />
      ))}
    </>
  );
}
function Chat({ c, back }: { c: Thread; back: () => void }) {
  const { user } = useAccount();
  const { sync, typing, status } = useRealtime();
  const path = "/conversations/" + c.id;
  const { data, error, next } = usePages<Message>(
    path + "/messages",
    "before",
    "seq",
  );
  const [reply, setReply] = useState<Message>();
  const [report, reporting] = useState<Message>();
  const [feedback, notify] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const latest = data?.[0]?.id;
  const closed = c.status !== "ACTIVE" || c.blocked || c.restricted;
  const history = data?.slice().reverse();
  useEffect(() => {
    if (!latest || !end.current) return;
    const el = end.current;
    const box = el.parentElement!;
    if (
      data?.[0]?.sender_id === user.id ||
      !box.dataset.init ||
      box.scrollHeight - box.scrollTop - box.clientHeight < 220
    )
      box.scrollTop = box.scrollHeight;
    box.dataset.init = "1";
    let visible = false,
      read = false;
    function seen() {
      if (
        document.visibilityState === "visible" &&
        visible &&
        !read &&
        document.hasFocus()
      ) {
        read = true;
        api(path + "/read", "POST", { messageId: latest })
          .then(sync)
          .catch(() => {
            read = false;
          });
      }
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        seen();
      },
      { root: box },
    );
    observer.observe(el);
    window.addEventListener("focus", seen);
    document.addEventListener("visibilitychange", seen);
    api("/messages/" + latest + "/delivered", "POST").catch(() => {});
    return () => {
      observer.disconnect();
      window.removeEventListener("focus", seen);
      document.removeEventListener("visibilitychange", seen);
    };
  }, [latest, path, sync]);
  async function action(url: string, method = "POST", body?: unknown) {
    try {
      await api(url, method, body);
      sync();
      notify("");
      return true;
    } catch {
      notify("Não foi possível concluir. Tente novamente.");
      return false;
    }
  }
  const controls = (
    <div className="rwcontrols">
      <strong>{c.service}</strong>
      <small>{c.status === "ACTIVE" ? "Solicitação ativa" : "Encerrada"}</small>
      <button
        className="secondary"
        onClick={() =>
          action(path + (c.archived_at ? "/unarchive" : "/archive"))
        }
      >
        {c.archived_at ? "Desarquivar" : "Arquivar"}
      </button>
      <button
        className="secondary"
        onClick={() =>
          action(path + "/preferences", "PATCH", { muted: !c.muted })
        }
      >
        {c.muted ? "Reativar avisos" : "Silenciar"}
      </button>
      <button
        className="secondary"
        onClick={() => {
          if (c.blocked || confirm("Bloquear novas mensagens desta pessoa?"))
            action(
              "/users/" + c.peer + "/block",
              c.blocked ? "DELETE" : "POST",
            );
        }}
      >
        {c.blocked ? "Desbloquear" : "Bloquear"}
      </button>
      <details>
        <summary>Ajuda e segurança</summary>
        <p>
          Use o menu da mensagem para denunciar. Não envie documentos, senhas ou
          dados pessoais. O bloqueio mantém o histórico e não cancela o serviço.
        </p>
      </details>
    </div>
  );
  return (
    <>
      <section className="rwthread">
        <div className="rwrow">
          <button
            className="secondary"
            aria-label="Voltar às conversas"
            onClick={back}
          >
            <ArrowLeft size={18} />
          </button>
          <Picture c={c} />
          <strong>
            {c.name}
            <small>{typing === c.id ? "Digitando…" : status}</small>
          </strong>
          <details className="rwmore">
            <summary aria-label="Opções da conversa">
              <MoreHorizontal />
            </summary>
            {controls}
          </details>
        </div>
        <div className="rwhistory">
          {next}
          {error ? (
            <p role="alert">Falha ao carregar o histórico.</p>
          ) : !history ? (
            "Carregando…"
          ) : !history.length ? (
            "Nenhuma mensagem."
          ) : (
            history.map((m, i) => {
              const own = m.sender_id === user.id;
              const url = "/messages/" + m.id;
              return (
                <div key={m.id}>
                  {(!i ||
                    date(history[i - 1].created_at) !== date(m.created_at)) && (
                    <small className="rwdate">{date(m.created_at)}</small>
                  )}
                  {m.type === "SYSTEM" ? (
                    <p className="rwdate">{m.content}</p>
                  ) : (
                    <article className={own ? "own" : ""}>
                      {m.deleted_at ? (
                        "Mensagem removida"
                      ) : (
                        <>
                          {m.reply && <blockquote>{m.reply}</blockquote>}
                          {m.type === "IMAGE" && <Attachment id={m.id} />}
                          {m.content}
                        </>
                      )}
                      <small>
                        {time(m.created_at)} {m.edited_at && "· editada"}{" "}
                        {own &&
                          (Number(c.read_seq) >= +m.seq
                            ? "· Lida"
                            : Number(c.delivered_seq) >= +m.seq
                              ? "· Entregue"
                              : "· Enviada")}
                      </small>
                      {!m.deleted_at && (
                        <details>
                          <summary aria-label="Ações da mensagem">
                            <MoreHorizontal size={16} />
                          </summary>
                          {!closed && (
                            <button
                              className="secondary"
                              onClick={() => setReply(m)}
                            >
                              Responder
                            </button>
                          )}
                          {own ? (
                            <>
                              {!closed && (
                                <button
                                  className="secondary"
                                  onClick={() => {
                                    const content = prompt(
                                      "Editar mensagem",
                                      m.content,
                                    );
                                    if (content?.trim())
                                      action(url, "PATCH", { content });
                                  }}
                                >
                                  Editar
                                </button>
                              )}
                              <button
                                className="secondary"
                                onClick={() => {
                                  if (confirm("Remover mensagem?"))
                                    action(url, "DELETE");
                                }}
                              >
                                Remover
                              </button>
                            </>
                          ) : (
                            <button
                              className="secondary"
                              onClick={() => reporting(m)}
                            >
                              Denunciar
                            </button>
                          )}
                        </details>
                      )}
                    </article>
                  )}
                </div>
              );
            })
          )}
          <div ref={end} style={{ height: 2 }} />
        </div>
        <span className="rwonly" aria-live="polite" key={latest}>
          {data?.[0]?.sender_id !== user.id && latest
            ? "Mensagem recebida"
            : ""}
        </span>
        {feedback && <p role="status">{feedback}</p>}
        {report && (
          <form
            className="card"
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await action(
                  "/messages/" + report.id + "/report",
                  "POST",
                  Object.fromEntries(new FormData(e.currentTarget)),
                )
              ) {
                reporting(undefined);
                notify("Denúncia registrada.");
              }
            }}
          >
            <label>
              Motivo
              <select name="reason">
                {Object.entries({
                  SPAM: "Spam",
                  HARASSMENT: "Assédio",
                  FRAUD: "Fraude",
                  INAPPROPRIATE_CONTENT: "Conteúdo inadequado",
                  PRIVACY_VIOLATION: "Privacidade",
                  OTHER: "Outro",
                }).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <input aria-label="Descrição" name="description" maxLength={1000} />
            <button>Enviar denúncia</button>
            <button
              type="button"
              className="secondary"
              onClick={() => reporting(undefined)}
            >
              Cancelar
            </button>
          </form>
        )}
        {closed ? (
          <p>
            {c.blocked
              ? "Usuário bloqueado"
              : c.restricted
                ? "Envio indisponível"
                : "Conversa encerrada"}
          </p>
        ) : (
          <Composer id={c.id} reply={reply} clear={() => setReply(undefined)} />
        )}
      </section>
      <div className="rwside">{controls}</div>
    </>
  );
}
function Preview({ file }: { file: File }) {
  const [src, set] = useState("");
  useEffect(() => {
    const url = URL.createObjectURL(file);
    set(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return src ? <img width="60" src={src} alt="Prévia do anexo" /> : null;
}
function Composer({
  id,
  reply,
  clear,
}: {
  id: string;
  reply?: Message;
  clear: () => void;
}) {
  const { sendTyping, sync } = useRealtime();
  const [content, write] = useState("");
  const [files, attach] = useState<File[]>([]);
  const [state, set] = useState("");
  const client = useRef("");
  useEffect(() => {
    client.current = "";
  }, [reply?.id]);
  const last = useRef(0);
  const timer = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const stop = useCallback(() => {
    clearTimeout(timer.current);
    sendTyping(id, false);
    last.current = 0;
  }, [sendTyping, id]);
  useEffect(() => () => stop(), [stop]);
  const busy = state === "Enviando…";
  async function send() {
    if (busy || (!content.trim() && !files.length)) return;
    stop();
    set("Enviando…");
    client.current ||= crypto.randomUUID();
    const data = {
      content,
      clientId: client.current,
      ...(reply ? { reply: reply.id } : {}),
    };
    const form = new FormData();
    Object.entries(data).forEach(([k, v]) => form.append(k, v));
    files.forEach((f) => form.append("images", f));
    try {
      await api(
        "/conversations/" + id + (files.length ? "/attachments" : "/messages"),
        "POST",
        files.length ? form : data,
      );
      set("");
      client.current = "";
      write("");
      attach([]);
      clear();
      sync();
    } catch {
      set(
        files.length
          ? "Falha no envio. Confira se a imagem foi aprovada."
          : "Falha no envio.",
      );
    }
  }
  return (
    <div>
      {reply && (
        <button disabled={busy} className="secondary" onClick={clear}>
          Resposta · {reply.content.slice(0, 50)} ×
        </button>
      )}
      {files.map((f, i) => (
        <button
          key={i}
          disabled={busy}
          className="secondary"
          aria-label="Remover imagem"
          onClick={() => {
            client.current = "";
            attach(files.filter((x) => x !== f));
          }}
        >
          <Preview file={f} />×
        </button>
      ))}
      <small role="status">{state}</small>
      <div className="rwrow">
        <input
          hidden
          ref={input}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            const chosen = Array.from(e.target.files || []);
            e.target.value = "";
            if (
              chosen.length > 3 ||
              chosen.some(
                (f) =>
                  f.size > 5242880 ||
                  !["image/jpeg", "image/png", "image/webp"].includes(f.type),
              )
            )
              return set("Selecione até três imagens de até 5 MB cada.");
            client.current = "";
            attach(chosen);
            set("");
          }}
        />
        <button
          className="secondary"
          disabled={busy}
          aria-label="Anexar imagens"
          onClick={() => input.current?.click()}
        >
          <ImagePlus size={18} />
        </button>
        <textarea
          rows={2}
          maxLength={4000}
          disabled={busy}
          value={content}
          placeholder="Escreva uma mensagem"
          aria-label="Mensagem"
          onChange={(e) => {
            client.current = "";
            write(e.target.value);
            set("");
            if (Date.now() - last.current > 1400) {
              sendTyping(id, true);
              last.current = Date.now();
            }
            clearTimeout(timer.current);
            timer.current = window.setTimeout(stop, 2000);
          }}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              send();
            }
          }}
        />
        <button
          disabled={busy || (!content.trim() && !files.length)}
          onClick={send}
          aria-label={state.startsWith("Falha") ? "Reenviar" : "Enviar"}
        >
          {state.startsWith("Falha") ? "Reenviar" : <Send size={18} />}
        </button>
      </div>
    </div>
  );
}
