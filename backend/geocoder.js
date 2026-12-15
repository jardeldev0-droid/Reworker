import { z } from 'zod'
const feature = z.object({
  geometry: z.object({
    type: z.literal('Point'),
    coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
  }),
  properties: z.object({
    countrycode: z.literal('BR'),
    name: z.string().optional(),
    city: z.string().optional(),
    district: z.string().optional(),
    state: z.string().optional(),
    type: z.string().optional(),
    street: z.string().optional(),
  }),
})
const round = (n) => Number(n.toFixed(3))
export async function photon(input) {
  const reverse = !input.q
  const url = new URL(
    (process.env.GEOCODING_BASE_URL || 'https://photon.komoot.io').replace(/\/$/, '') +
      (reverse ? '/reverse/' : '/api/'),
  )
  url.search = new URLSearchParams(
    reverse
      ? { lat: round(input.latitude), lon: round(input.longitude), limit: 1 }
      : { q: input.q, countrycode: 'BR', limit: 5 },
  )
  const response = await fetch(url, {
    signal: AbortSignal.timeout(6000),
    headers: { 'User-Agent': 'Reworker/0.4 (github.com/jardeldev0-droid/Reworker)' },
  })
  if (!response.ok) throw Error('provider')
  const data = await response.json()
  return data.features.slice(0, 5).flatMap((item) => {
    const parsed = feature.safeParse(item)
    if (!parsed.success) return []
    const { properties: p, geometry: g } = parsed.data
    const label = [
      ...new Set(
        [
          !reverse && (p.name || p.street),
          p.district,
          p.city || (p.type === 'city' && p.name),
          p.state,
        ].filter(Boolean),
      ),
    ].join(', ')
    if (!label) return []
    return [
      reverse
        ? { label }
        : { label, latitude: round(g.coordinates[1]), longitude: round(g.coordinates[0]) },
    ]
  })
}
export function cached(provider) {
  const entries = new Map()
  return async (input) => {
    if (!input.q) return provider(input)
    const key = input.q.toLowerCase()
    const hit = entries.get(key)
    if (hit?.until > Date.now()) return hit.value
    if (entries.size >= 128) entries.delete(entries.keys().next().value)
    const value = provider(input)
    entries.set(key, { value, until: Date.now() + 60000 })
    try {
      return await value
    } catch (e) {
      entries.delete(key)
      throw e
    }
  }
}
