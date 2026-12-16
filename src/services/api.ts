/// <reference types="vite/client" />
import { demo, demoRequest } from "./demo";
export const base = import.meta.env.PROD
  ? "/api/v1"
  : import.meta.env.VITE_API_URL || "/api/v1";
async function renew() {
  const refresh = () =>
    fetch(base + "/auth/refresh", { method: "POST", credentials: "include" });
  if (!navigator.locks) return refresh();
  return navigator.locks.request("rw.session", async () => {
    const current = await fetch(base + "/me", {
      credentials: "include",
      cache: "no-store",
    });
    return current.status === 401 ? refresh() : current;
  });
}
let renewing: Promise<Response> | undefined;

export async function api<T>(
  path: string,
  method = "GET",
  data?: unknown,
  retry = true,
  signal?: AbortSignal,
): Promise<T> {
  if (demo) return demoRequest(path, method) as T;
  const response = await fetch(base + path, {
    signal,
    method,
    credentials: "include",
    headers:
      data && !(data instanceof FormData)
        ? { "Content-Type": "application/json" }
        : {},
    body: data instanceof FormData ? data : JSON.stringify(data),
  }).catch(() => {
    throw new Error("Não foi possível acessar a API. Confira a conexão.");
  });
  if (response.status === 401 && !path.startsWith("/auth/")) {
    if (retry) {
      renewing ??= renew()
        .catch(() => {
          throw Error("Conexão interrompida. Tente novamente.");
        })
        .finally(() => {
          renewing = undefined;
        });
      const refreshed = await renewing;
      if (
        refreshed.status === 204 ||
        (refreshed.ok &&
          refreshed.headers.get("content-type")?.includes("application/json"))
      )
        return api<T>(path, method, data, false, signal);
      if (refreshed.status !== 401)
        throw new Error("Não foi possível renovar a sessão.");
    }
    window.location.replace(
      "/login?session=" +
        (sessionStorage.getItem("rw.connected") ? "expired" : "missing"),
    );
    throw new Error("Entre novamente.");
  }
  if (response.status === 503 && path === "/auth/recover")
    throw Error("Recuperação por e-mail indisponível. Tente mais tarde.");
  if (response.status >= 500)
    throw Error("Serviço temporariamente indisponível. Tente novamente.");
  if (response.status === 204) return undefined as T;
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new Error(
      "A API não respondeu como esperado. Confira a conexão e a versão do servidor.",
    );
  }
  const body = await response.json().catch(() => {
    throw new Error("Resposta inválida da API. Tente novamente.");
  });
  if (!response.ok) throw new Error(body.message || "Erro na API.");
  return body;
}
