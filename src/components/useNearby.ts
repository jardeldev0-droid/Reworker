import {demo} from '../services/demo'
import { useState, useEffect, useRef } from 'react'
import { api } from '../services/api'
export type Point = { latitude: number; longitude: number }
export type Place = Point & { label: string }
export type Person = Point & {
  id: string
  name: string
  categories: string[]
  distanceMeters: number
  availability: 'AVAILABLE' | 'BUSY' | 'OFFLINE'
  city: string
  state: string
  startingPrice: number | null
}
export const radii = [1, 3, 5, 10, 20, 50]
export function formatDistance(meters: number) {
  return meters < 100 ? 'menos de 100 m' : (meters / 1000).toLocaleString('pt-BR',{maximumFractionDigits:2}) + ' km'
}
const preset = Number(import.meta.env.VITE_DEFAULT_SEARCH_RADIUS_KM)
export const initial = {
  radiusKm: String(radii.includes(preset) ? preset : 10),
  category: '',
  availability: '',
  minPrice: '',
  maxPrice: '',
  experience: '',
  city: '',
  state: '',
}
export function rounded(p: Point) {
  return { latitude: +p.latitude.toFixed(3), longitude: +p.longitude.toFixed(3) }
}
export function useLookup<T>(path: string, delay = 400) {
  const [result, set] = useState<{ path: string; data?: T; error?: string }>({ path: '' })
  const [retry, refresh] = useState(0)
  useEffect(() => {
    set({ path })
    if (!path) return
    const c = new AbortController()
    const timer = setTimeout(
      () =>
        api<T>(path, 'GET', undefined, true, c.signal)
          .then((data) => {
            if (!c.signal.aborted) set({ path, data })
          })
          .catch((e) => {
            if (!c.signal.aborted) set({ path, error: e.message })
          }),
      delay,
    )
    return () => {
      clearTimeout(timer)
      c.abort()
    }
  }, [path, delay, retry])
  return { ...(result.path === path ? result : {}), again: () => refresh((v) => v + 1) }
}
const demoOrigin: Place | undefined = demo || import.meta.env.VITE_DEMO_CARUARU === 'true'
  ? { latitude: -8.285, longitude: -35.96, label: 'Caruaru, PE · localização de teste' }
  : undefined
export function useNearby(user: string, category: string) {
  const key = 'rw-place-' + user
  const [place, locate] = useState<Place | undefined>(demoOrigin)
  const [saved, save] = useState<Place | undefined>(() => {
    try {
      const p = JSON.parse(localStorage.getItem(key) || 'null')
      if (
        p &&
        typeof p.label === 'string' &&
        Number.isFinite(p.latitude) &&
        Math.abs(p.latitude) <= 90 &&
        Number.isFinite(p.longitude) &&
        Math.abs(p.longitude) <= 180
      )
        return p
    } catch {
      return
    }
  })
  const [query, type] = useState('')
  const pending = useRef(0)
  useEffect(() => {
    if (demoOrigin) return
    const token = ++pending.current
    if (window.isSecureContext && navigator.geolocation && navigator.permissions) {
      navigator.permissions.query({ name: 'geolocation' }).then(({ state }) => {
        if (state !== 'granted' || token !== pending.current) return
        navigator.geolocation.getCurrentPosition(
          ({ coords }) => {
            if (token === pending.current) locate({ ...rounded(coords), label: 'Minha localização' })
          },
          () => {}, // A busca manual continua disponível se a leitura automática falhar.
          { timeout: 10000, maximumAge: 60000 },
        )
      }).catch(() => {}) // Alguns navegadores só permitem consultar pelo botão.
    }
    return () => { pending.current++ }
  }, [])
  const [gps, status] = useState('')
  const [filters, filter] = useState({ ...initial, category })
  const [page, paginate] = useState(1)
  const [selected, select] = useState('')
  const [showList, toggle] = useState(false)
  function reset() {
    select('')
    paginate(1)
  }
  function choose(p: Place) {
    pending.current++
    reset()
    type('')
    status('')
    locate({ ...rounded(p), label: p.label })
    toggle(false)
  }
  function removeSaved() {
    try {
      localStorage.removeItem(key)
      save(undefined)
      status('')
    } catch {
      status('Armazenamento indisponível.')
    }
  }
  function gpsOnce() {
    if (demoOrigin) return choose(demoOrigin)
    if (!window.isSecureContext || !navigator.geolocation)
      return status('Use HTTPS ou localhost, ou informe a localização manualmente.')
    status('Buscando localização…')
    const token = ++pending.current
    navigator.geolocation.getCurrentPosition(
      (p) => token === pending.current && choose({ ...rounded(p.coords), label: 'Minha localização' }),
      (e) =>
        token === pending.current &&
        status(
          (e.code === 1
            ? 'Permissão negada.'
            : e.code === 3
              ? 'Tempo esgotado.'
              : 'Localização indisponível.') + ' Informe a região manualmente.',
        ),
      { timeout: 10000, maximumAge: 60000 },
    )
  }
  const suggestions = useLookup<Place[]>(
    query.trim().length >= 3 ? '/location/search?q=' + encodeURIComponent(query.trim()) : '',
  )
  const params = new URLSearchParams()
  if (place)
    Object.entries({ ...rounded(place), ...filters, page }).forEach(([k, v]) => {
      if (v !== '') params.set(k, String(v))
    })
  const result = useLookup<{ items: Person[]; hasNext: boolean }>(
    place ? '/professionals/nearby?' + params : '',
  )
  const reverse = useLookup<{ label: string } | null>(
    place && ['Minha localização', 'Centro do mapa', 'Área salva'].includes(place.label)
      ? '/location/reverse?' +
          new URLSearchParams({ latitude: String(place.latitude), longitude: String(place.longitude) })
      : '',
  )
  return {
    place,
    saved,
    removeSaved,
    choose,
    gps,
    gpsOnce,
    query,
    type: (value: string) => {
      pending.current++
      type(value)
    },
    suggestions,
    filters,
    update: (patch: Partial<typeof initial>) => {
      reset()
      filter({ ...filters, ...patch })
    },
    page,
    go: (p: number) => {
      select('')
      paginate(p)
    },
    selected,
    select,
    showList,
    toggle,
    result,
    reverse,
  }
}
