import { api } from "./api";
export const labels: Record<string, string> = {
  PENDING: "Aguardando resposta",
  ACCEPTED: "Aguardando orçamento",
  REJECTED: "Recusada",
  QUOTE_SENT: "Orçamento enviado",
  QUOTE_ACCEPTED: "Orçamento aprovado",
  SCHEDULED: "Agendado",
  IN_PROGRESS: "Em andamento",
  AWAITING_CONFIRMATION: "Aguardando confirmação",
  COMPLETED: "Concluído",
  CANCELLED: "Cancelado",
  EXPIRED: "Expirado",
  SUPERSEDED: "Substituído",
  CONFIRMED: "Confirmado",
  RESCHEDULED: "Reagendado",
};
export const stamp = (value: string) =>
  new Date(value).toLocaleString("pt-BR", {
    timeZone: "America/Recife",
    dateStyle: "short",
    timeStyle: "short",
  });
export const money = (value: string | number) =>
  Number(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export type Row = {
  id: string;
  title: string;
  category: string;
  status: string;
  peer: string;
  created_at: string;
  region: string;
  description: string;
  day?: string;
  preferred_period?: string;
  total?: string;
  starts_at?: string;
};
export type Results = {
  rows: Row[];
  more: boolean;
  overview?: {
    pending: number;
    quotes: number;
    running: number;
    upcoming?: string;
  };
};
export type Quote = {
  id: string;
  version: number;
  status: string;
  description: string;
  labor: string;
  materials: string;
  extra: string;
  total: string;
  duration: number;
  valid_until: string;
};
export type Slot = { starts_at: string; ends_at: string };
export type Booking = Slot & { id: string; status: string };
export type Detail = Pick<
  Row,
  | "title"
  | "category"
  | "status"
  | "id"
  | "region"
  | "description"
  | "day"
  | "created_at"
> & {
  professional: string;
  client: string;
  service: string;
  period?: string;
  address?: Record<string, string>;
  role: "client" | "professional";
  profileId: string;
  actions: string[];
  quotes: Quote[];
  bookings: Booking[];
  booking?: Booking;
  proposal?: { id: string; starts_at: string; mine: boolean };
  history: {
    event_id: string;
    action: string;
    created_at: string;
    new_status: string;
    reason?: string;
  }[];
};
export type Options = {
  services: {
    id: string;
    profile: string;
    display_name: string;
    name: string;
    description: string;
  }[];
  addresses: {
    id: string;
    street: string;
    number: string;
    city: string;
    state: string;
  }[];
};
export const requestService = {
  create: (body: unknown) => api<{ id: string }>("/requests", "POST", body),
  async attach(id: string, file: File) {
    const data = new FormData();
    data.set("image", file);
    await api("/requests/" + id + "/attachments", "POST", data);
  },
  conversation: (id: string) =>
    api<{ id: string }>("/requests/" + id + "/conversation", "POST"),
};
