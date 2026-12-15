import { useSearchParams } from "react-router-dom";
import { conversations, professionals, messages } from "../mocks/data";
import { Avatar, EmptyState } from "../components/ui";
export function Conversations() {
  const [params, setParams] = useSearchParams();
  const id = conversations.find((c) => c.id === params.get("id"))?.id ?? "0";
  const list = messages.filter((m) => m.conversationId === id);
  return (
    <>
      <h1>Conversas</h1>
      <div className="chat">
        <aside>
          <h3>Suas conversas</h3>
          {conversations.map((c) => {
            const p = professionals.find((p) => p.id === c.professionalId)!;
            return (
              <button
                className={id === c.id ? "" : "secondary"}
                key={c.id}
                onClick={() => setParams({ id: c.id })}
              >
                <Avatar name={p.name} />
                {p.name}
              </button>
            );
          })}
        </aside>
        <section>
          <h3>{professionals.find((p) => p.id === id)?.name}</h3>
          <div className="messages">
            {list.length ? (
              list.map((m) => (
                <p key={m.id} className={m.outgoing ? "outgoing" : ""}>
                  {m.text}
                </p>
              ))
            ) : (
              <EmptyState>Sem mensagens demonstrativas.</EmptyState>
            )}
          </div>
          <input
            disabled
            aria-label="Mensagem"
            placeholder="Envio disponível em etapa futura"
          />
        </section>
      </div>
    </>
  );
}
