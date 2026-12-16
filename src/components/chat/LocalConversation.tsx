import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { Avatar } from "../ui";
import { useAccount } from "../../layouts/MainLayout";

type Message = { text: string; own: boolean; time: string };
function message(text: string, own = false): Message {
  return {
    text,
    own,
    time: new Date().toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    }),
  };
}
function reply(text: string) {
  const line = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (/preco|quanto|orcamento|valor|custa/.test(line))
    return "A pintura começa em R$ 150. Quantas paredes você quer pintar?";
  if (/horario|agenda|amanha|hoje|disponivel|quando/.test(line))
    return "Tenho horários às 9h e às 14h. Qual seria melhor para você?";
  if (/obrigad|valeu/.test(line))
    return "Por nada! Se tiver outra dúvida sobre a pintura, pode perguntar.";
  if (/parede|quarto|sala|pintura/.test(line))
    return "Entendi! Você quer manter a cor atual ou mudar para outra cor?";
  if (/oi\b|ola|bom dia|boa tarde|boa noite/.test(line))
    return "Olá! Tudo bem? Você quer um orçamento de pintura ou consultar horários?";
  return "Certo! Você quer saber o preço ou os horários disponíveis para pintura?";
}

export function useLocalChatAccess() {
  const { user } = useAccount();
  const [allowed, set] = useState("");
  useEffect(() => {
    let active = true;
    if (!import.meta.env.DEV || !crypto.subtle) return;
    crypto.subtle
      .digest("SHA-256", new TextEncoder().encode(user.id))
      .then((bytes) => {
        const hash = Array.from(new Uint8Array(bytes), (n) =>
          n.toString(16).padStart(2, "0"),
        ).join("");
        if (active)
          set(
            hash ===
              "44463581d67229ad9b3298d940b4262d4f84b40dd1be24c12a6f965368f3276e"
              ? user.id
              : "denied",
          );
      });
    return () => {
      active = false;
    };
  }, [user.id]);
  return { pending: !allowed, allowed: allowed === user.id };
}
export function LocalConversation() {
  const { user } = useAccount();
  const { pending, allowed } = useLocalChatAccess();
  if (!allowed)
    return (
      <div className="card">
        {!pending
          ? "O chat ainda não está disponível para esta conta."
          : "Carregando conversa…"}
      </div>
    );
  return <Thread key={user.id} />;
}

function Thread() {
  const [messages, setMessages] = useState(() => [
    message("Olá! Sou o Rafael. Como posso ajudar com a pintura?"),
  ]);
  const [draft, write] = useState("");
  const [typing, setTyping] = useState(false);
  const history = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const box = history.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [messages, typing]);
  useEffect(() => {
    if (!typing) return;
    const last = messages[messages.length - 1];
    const timer = setTimeout(() => {
      const response = message(reply(last.text));
      setMessages((previous) => [...previous, response]);
      setTyping(false);
    }, 850);
    return () => clearTimeout(timer);
  }, [messages, typing]);
  function send() {
    const text = draft.trim();
    if (!text || typing) return;
    setMessages([...messages, message(text, true)]);
    write("");
    setTyping(true);
    input.current?.focus();
  }
  return (
    <div className="rwchat selected">
      <aside>
        <div className="rwrow">
          <Avatar name="Rafael Lima" />
          <div>
            <strong>Rafael Lima</strong>
            <small>Pintura · Caruaru</small>
          </div>
        </div>
      </aside>
      <section className="rwthread" aria-label="Conversa com Rafael">
        <div className="rwrow">
          <Avatar name="Rafael Lima" />
          <div>
            <strong>Rafael Lima</strong>
            <small>Conversa local · Respostas automáticas</small>
          </div>
        </div>
        <div
          className="rwhistory"
          ref={history}
          role="log"
          aria-label="Mensagens"
        >
          {messages.map((m, i) => (
            <article key={i} className={m.own ? "own" : ""}>
              {m.text}
              <small>{m.time}</small>
            </article>
          ))}
          {typing && <small>Rafael está digitando…</small>}
        </div>
        <form
          className="rwrow"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <textarea
            ref={input}
            rows={1}
            aria-label="Mensagem"
            placeholder="Digite uma mensagem"
            maxLength={1000}
            value={draft}
            onChange={(e) => write(e.target.value)}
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
          <button disabled={typing || !draft.trim()} aria-label="Enviar">
            <Send size={19} />
          </button>
        </form>
      </section>
      <div className="rwside">
        <strong>Pintura residencial</strong>
        <p>A partir de R$ 150</p>
        <small>
          As mensagens ficam nesta tela e são apagadas ao sair da conversa.
          Nenhum serviço será agendado.
        </small>
      </div>
    </div>
  );
}
