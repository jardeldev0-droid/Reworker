import { useSyncExternalStore } from "react";
import { profiles, person } from "./demoDirectory";
import { demo } from "./demo";
import { preferencesService } from "./preferencesService";
const key = "rw.school.v3";
const minute = 60000;
export const stamp = (time: number) =>
  new Date(time).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
export function day(time: number) {
  const d = new Date(time);
  return new Date(time - d.getTimezoneOffset() * minute)
    .toISOString()
    .slice(0, 10);
}
export const stages = [
  "Aguardando resposta",
  "Aceita",
  "Orçamento recebido",
  "Orçamento aprovado",
  "Agendada",
  "Em andamento",
  "Aguardando confirmação",
  "Concluída",
  "Cancelada",
  "Recusada",
  "Expirada",
];
const scripts = [
  [
    1,
    "Dá para instalar duas tomadas na cozinha?|Sim, existe um ponto perto da bancada?|Tem um ao lado da pia.|Posso verificar a extensão na visita.|Combinado. Pode confirmar?|Aceitei seu pedido agora.",
  ],
  [
    0,
    "Boa tarde! Tem horário para pintar uma sala?|Quinta de manhã funciona para você?|Sim. Quanto fica com uma parede colorida?|Com a segunda cor fica R$ 250.|Pode enviar a proposta?|Enviei o orçamento com as duas cores.",
  ],
  [
    2,
    "A torneira não para de pingar.|A água sai pela base ou pela ponta?|Pela ponta, mesmo fechada.|Vou conferir a vedação. Pode ser pela manhã?|Sim, obrigada!",
  ],
  [
    8,
    "Preciso montar um guarda-roupa de seis portas.|As peças estão no quarto?|Sim, tudo separado.|Ótimo. Vou reservar a tarde.|Precisa de mais alguma coisa?|Só de espaço livre para a montagem.",
  ],
  [
    3,
    "Você faz limpeza de apartamento?|Faço sim. Quantos quartos?|Dois e uma varanda pequena.|Consigo incluir a varanda na diária.|Perfeito, vou reservar.|Separei o horário para você.",
  ],
  [
    9,
    "O ar está fazendo barulho.|Quando começou?|Depois da última semana de calor.|Vou avaliar os filtros e a fixação.|Certo, fico no aguardo.",
  ],
  [
    7,
    "Pode cuidar do canteiro da varanda?|Ele recebe sol direto?|Só no começo do dia.|Vou separar algumas opções de meia sombra.|Gosto de ervas aromáticas.|Podemos começar com hortelã.",
  ],
  [
    6,
    "Meu computador demora para ligar.|Já fez uma cópia dos arquivos?|Sim, ontem.|Ótimo. Primeiro vou avaliar o disco.|Me avisa antes de trocar algo?|Claro, envio o valor antes.",
  ],
] as const;
export type Message = { text: string; mine: boolean; time: number };
export type Thread = {
  pro: string;
  messages: Message[];
  unread: boolean;
  archived: boolean;
};
export type Order = {
  id: string;
  pro: string;
  title: string;
  note: string;
  estimated: number;
  quote: number;
  stage: number;
  date: number;
  created: number;
  log: { time: number; text: string }[];
  rating: number;
};
type Notice = { text: string; url: string; time: number; read: boolean };
type State = {
  orders: Order[];
  threads: Thread[];
  favorites: string[];
  notices: Notice[];
};
function initial(): State {
  const now = Date.now();
  const threads = scripts.map(([index, script], j) => ({
    pro: profiles[index].id,
    archived: false,
    unread: [0, 3, 6].includes(j),
    messages: script
      .split("|")
      .map((text, i) => ({
        text,
        mine: i % 2 === 0,
        time: now - (30 + j * 205 - i * 4) * minute,
      })),
  }));
  const entries = [
    [0, 2, 3],
    [1, 1, 2],
    [2, 0, 4],
    [3, 3, 6],
    [8, 4, 1],
    [9, 4, 3],
    [7, 4, 5],
    [6, 5, 0],
    [11, 6, 0],
    [5, 7, -2],
    [10, 8, -3],
    [4, 7, -9],
    [16, 4, 11],
    [18, 4, 18],
    [22, 4, 7],
    [14, 7, -33],
    [24, 4, 24],
    [25, 7, -14],
  ];
  const orders = entries.map(([index, stage, offset], j) => {
    const p = profiles[index],
      service = p.services[j === 14 || j === 17 ? 1 : 0],
      d = new Date(now);
    d.setDate(d.getDate() + offset);
    if (offset) d.setHours(p.start + (j % 5), 0, 0, 0);
    else d.setMinutes(d.getMinutes() - (stage === 5 ? 30 : 120));
    const date = d.getTime(),
      created = Math.min(date, now) - (j + 2) * 86400000;
    const steps =
      stage === 8
        ? [0, 1, 2, 3, 4, 8]
        : Array.from({ length: stage + 1 }, (_, n) => n);
    return {
      id: "rw-" + (101 + j),
      pro: p.id,
      title: service.name,
      note: [
        "Sala com uma parede colorida",
        "Dois pontos na bancada",
        "Gotejamento contínuo",
        "Dois quartos e varanda",
        "Seis portas de correr",
        "Ruído ao ligar",
        "Canteiro com meia sombra",
        "Inicialização lenta",
        "Duas peças na sala",
        "Alinhar portas do armário",
        "Porta lateral",
        "Trinca superficial",
        "Piso da varanda",
        "Melhorar sinal na sala",
        "Fechadura interna",
        "Pia da cozinha",
        "Cor verde suave",
        "Ventilador da sala",
      ][j],
      estimated: service.price,
      quote: j === 0 ? 250 : service.price,
      stage,
      date,
      created,
      rating: stage === 7 ? 4 + (j % 2) : 0,
      log: steps.map((n, i) => ({
        text: stages[n],
        time:
          created +
          Math.floor(
            ((Math.min(date, now) - created - (j + 1) * 60 * minute) * i) /
              Math.max(1, steps.length - 1),
          ),
      })),
    };
  });
  const notices: Notice[] = orders.map((o, i) => ({
    text: person(o.pro).name + " · " + o.title + " · " + stages[o.stage],
    time: o.log.at(-1)!.time,
    read: i > 4,
    url: "/solicitacoes/" + o.id,
  }));
  for (const t of threads)
    if (t.unread)
      notices.push({
        text: person(t.pro).name + " enviou uma mensagem",
        url: "/conversas?pro=" + t.pro,
        time: t.messages.at(-1)!.time,
        read: false,
      });
  return {
    threads,
    orders,
    notices: notices.sort((a, b) => b.time - a.time),
    favorites: [],
  };
}
const listeners = new Set<() => void>();
let state: State = demo
  ? (JSON.parse(sessionStorage.getItem(key) || "null") ?? initial())
  : { orders: [], threads: [], notices: [], favorites: [] };
if (demo) sessionStorage.setItem(key, JSON.stringify(state));
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export const useSchool = () => useSyncExternalStore(subscribe, () => state);
export function save(changes: Partial<State>, text?: string, url?: string) {
  const next = { ...state, ...changes };
  const preferences = preferencesService.read().notifications;
  const flag = url?.startsWith("/conversas")
    ? 2
    : changes.orders?.[0].stage === 1
      ? 3
      : changes.orders?.[0].stage === 8
        ? 4
        : changes.orders?.[0].stage === 5
          ? 0
          : undefined;
  if (text && url && (flag === undefined || preferences[flag]))
    next.notices = [
      { text, url, time: Date.now(), read: false },
      ...next.notices,
    ];
  sessionStorage.setItem(key, JSON.stringify(next));
  state = next;
  listeners.forEach((fn) => fn());
}
export function restore() {
  for (const k of Object.keys(sessionStorage))
    if (k.startsWith("rw.school.")) sessionStorage.removeItem(k);
  location.replace("/dashboard");
}
export function record(
  o: Order,
  stage: number,
  date = o.date,
  action = stages[stage],
) {
  const next = {
    ...o,
    stage,
    date,
    log: [
      ...o.log,
      {
        time: Date.now(),
        text: action + (stage === 4 ? " · " + stamp(date) : ""),
      },
    ],
  };
  save(
    { orders: [next, ...state.orders.filter((x) => x.id !== o.id)] },
    person(o.pro).name + " · " + o.title + " · " + action,
    "/solicitacoes/" + o.id,
  );
}
export function thread(t: Thread, notify = false) {
  const url = "/conversas?pro=" + t.pro;
  save(
    {
      threads: [t, ...state.threads.filter((x) => x.pro !== t.pro)].sort(
        (a, b) => b.messages.at(-1)!.time - a.messages.at(-1)!.time,
      ),
      notices: state.notices.map((n) =>
        n.url === url ? { ...n, read: true } : n,
      ),
    },
    notify ? person(t.pro).name + " respondeu à conversa" : undefined,
    url,
  );
}
