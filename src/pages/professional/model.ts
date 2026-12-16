import { useCallback, useEffect, useState } from "react";
import { api } from "../../services/api";
export const home = "/professional/";
export const root = "/professionals/me";
export type Slot = { weekday: number; start: string; end: string };
export type Exception = {
  id: string;
  day: string;
  type: "UNAVAILABLE" | "EXTRA_AVAILABILITY";
  start: string;
  end: string;
  reason: string;
};
export type Area = {
  id: string;
  latitude: number;
  longitude: number;
  radiusKm: number;
  city: string;
  state: string;
  isActive: boolean;
};
export type Work = {
  id: string;
  title: string;
  description: string;
  url: string | null;
};
export type Service = {
  id: string;
  category_id: string;
  name: string;
  description: string;
  base_price: string | null;
  pricing: keyof typeof pricing;
  is_active: boolean;
};
export const pricing = {
  STARTING: "A partir de",
  FIXED: "Preço fixo",
  HOURLY: "Por hora",
  QUOTE: "Sob orçamento",
};
export const statuses = {
  AVAILABLE: "Disponível",
  BUSY: "Ocupado",
  OFFLINE: "Indisponível",
};
export const days = [
  "Domingo",
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
];
export const money = (s: Pick<Service, "pricing" | "base_price">) =>
  s.base_price != null
    ? pricing[s.pricing] + " · R$ " + s.base_price.replace(".", ",")
    : pricing.QUOTE;
// Dados derivados pelo backend a partir das contratações autorizadas.
export type BookingSummary =
  | {
      bookingsEnabled: false;
    }
  | {
      bookingsEnabled: true;
      appointments: {
        id: string;
        title: string;
        requestId: string;
        startsAt: string;
        endsAt: string;
        status: string;
      }[];
      totals: Record<string, number | null>;
    };
export type DashboardData = BookingSummary & {
  display_name: string | null;
  bio: string | null;
  experience_years: number | null;
  primary_category_id: string | null;
  hourly_rate: string | null;
  onboarding_step: number;
  verification_status: "VERIFIED" | "REJECTED" | "PENDING";
  availability_status: keyof typeof statuses;
  progress: {
    percent: number;
    ready: boolean;
    state: string;
    pending: { label: string; step: number }[];
  };
  is_published: boolean;
  unread: number | null;
  areas: Area[];
  services: Service[];
  week: Slot[];
  exceptions: Exception[];
  portfolio: Work[];
};
export function usePanel() {
  const [data, set] = useState<DashboardData>();
  const [notice, say] = useState("");
  const [error, fail] = useState("");
  const [busy, block] = useState(false);
  const load = useCallback(async (signal?: AbortSignal) => {
    const value = await api<DashboardData>(
      root + "/dashboard",
      "GET",
      undefined,
      true,
      signal,
    );
    if (!signal?.aborted) set(value);
  }, []);
  useEffect(() => {
    const ctrl = new AbortController();
    load(ctrl.signal).catch((e) => {
      if (!ctrl.signal.aborted) fail(e.message);
    });
    return () => ctrl.abort();
  }, [load]);
  async function save(path: string, body?: unknown, method = "PATCH") {
    if (busy) return false;
    block(true);
    say("");
    fail("");
    try {
      await api(path === "/me/avatar" ? path : root + path, method, body);
      await load();
      say("Alterações salvas.");
      return true;
    } catch (e) {
      fail((e as Error).message);
      return false;
    } finally {
      block(false);
    }
  }
  return { data, save, notice, error, busy, fail, say };
}
export type Props = {
  p: DashboardData;
  save: ReturnType<typeof usePanel>["save"];
};
export const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Recife" }).format(
    new Date(),
  );
