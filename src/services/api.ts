/// <reference types="vite/client" />
export const base = import.meta.env.VITE_API_URL || 'http://localhost:3333/api/v1'
let renewing: Promise<Response> | undefined

export async function api<T>(path: string, method = 'GET', data?: unknown, retry = true, signal?: AbortSignal): Promise<T> {
  const response = await fetch(base + path, {
    signal, method, credentials: 'include',
    headers: data && !(data instanceof FormData) ? { 'Content-Type': 'application/json' } : {},
    body: data instanceof FormData ? data : JSON.stringify(data),
  }).catch(() => { throw new Error('Não foi possível acessar a API. Confira a conexão.') })
  if (response.status === 401 && !path.startsWith('/auth/')) {
    if (retry) {
      renewing ??= fetch(base + '/auth/refresh', {method:'POST', credentials:'include'})
        .finally(() => { renewing = undefined })
      const refreshed = await renewing
      if (refreshed.ok) return api<T>(path, method, data, false, signal)
      if (refreshed.status !== 401) throw new Error('Não foi possível renovar a sessão.')
    }
    window.location.replace('/login')
    throw new Error('Entre novamente.')
  }
  if (response.status === 204) return undefined as T
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('A API não respondeu como esperado. Confira a conexão e a versão do servidor.')
  }
  const body = await response.json().catch(() => { throw new Error('Resposta inválida da API. Tente novamente.') })
  if (!response.ok) throw new Error(body.message || 'Erro na API.')
  return body
}
