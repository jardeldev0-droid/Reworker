import { z } from 'zod'
import { rateLimit } from 'express-rate-limit'
import { areas, nearbyQuery, catalog } from './geoRepository.js'
import { cached, photon } from './geocoder.js'
const number = z
  .union([
    z.number(),
    z
      .string()
      .regex(/^-?\d+(\.\d+)?$/)
      .transform(Number),
  ])
  .pipe(z.number())
const coord = z.strictObject({
  latitude: number.pipe(z.number().min(-90).max(90)),
  longitude: number.pipe(z.number().min(-180).max(180)),
})
const integer = (min, max) => number.pipe(z.int().min(min).max(max))
const city = z
  .string()
  .trim()
  .min(2)
  .max(100)
  .regex(/^[\p{L} .'-]+$/u)
const state = z.enum(
  'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' '),
)
const price = number.pipe(z.number().min(0).max(1e8)).optional()
const filters = coord
  .extend({
    radiusKm: integer(1, 50)
      .refine((v) => [1, 3, 5, 10, 20, 50].includes(v))
      .default(10),
    page: integer(1, 1000).default(1),
    limit: integer(1, 50).default(20),
    category: z.uuid().optional(),
    city: city.optional(),
    state: state.optional(),
    experience: integer(0, 100).optional(),
    availability: z.enum(['AVAILABLE', 'BUSY', 'OFFLINE']).optional(),
    minPrice: price,
    maxPrice: price,
  })
  .refine((f) => (f.minPrice ?? 0) <= (f.maxPrice ?? Infinity))
const area = coord.extend({ city, state, radiusKm: integer(1, 50), isActive: z.boolean().optional() })
const address = z.strictObject({
  q: z
    .string()
    .trim()
    .min(3)
    .max(150)
    .regex(/^[\p{L}\p{M}\d ,.'ºª/-]+$/u)
    .refine((q) => q.replace(/\D/g, '').length <= 8),
})
const path = '/professionals/me/service-areas'
const missing = (res) => res.status(404).json({ message: 'Registro não encontrado.' })
export function geoRoutes(api, db, provider = photon) {
  const lookup = cached(provider)
  const limit = (n) =>
    rateLimit({
      windowMs: 60000,
      limit: n,
      message: { message: 'Aguarde um minuto para pesquisar novamente.' },
    })
  api.use(['/location', '/professionals/nearby', '/professionals/map', path, '/addresses'], limit(90))
  api.use('/location', limit(25))
  api.get(['/location/search', '/location/geocode', '/location/reverse'], async (req, res) => {
    const input = (req.path.endsWith('/reverse') ? coord : address).parse(req.query)
    try {
      const results = await lookup(input)
      res.json(req.path.endsWith('/search') ? results : (results[0] ?? null))
    } catch {
      res.status(503).json({ message: 'Localização indisponível. Tente novamente ou use o mapa.' })
    }
  })
  api.get(['/professionals/nearby', '/professionals/map'], async (req, res) => {
    const f = filters.parse(req.query)
    const rows = await db.$queryRaw(nearbyQuery(f))
    res.json({
      items: rows.slice(0, f.limit),
      page: f.page,
      limit: f.limit,
      hasNext: rows.length > f.limit && f.page < 1000,
    })
  })
  api.get('/professionals', async (req, res) => res.json(await catalog(db)))
  api.use(path, async (req, res, next) => {
    const pro = await db.professional_profiles.findFirst({
      where: { user_id: req.userId, users: { role: 'PROFESSIONAL', is_active: true } },
      select: { id: true },
    })
    if (!pro) return res.status(403).json({ message: 'Acesso profissional necessário.' })
    req.areas = areas(db, pro.id)
    next()
  })
  api.get(path, async (req, res) => res.json(await req.areas.list()))
  api.post(path, async (req, res) =>
    res.status(201).json((await req.areas.add(area.parse(req.body)))[0]),
  )
  api.patch(path + '/:id', async (req, res) => {
    const [row] = await req.areas.edit(
      z.uuid().parse(req.params.id),
      area
        .partial()
        .refine((v) => Object.keys(v).length > 0)
        .parse(req.body),
    )
    if (!row) return missing(res)
    res.json(row)
  })
  api.delete(path + '/:id', async (req, res) => {
    if (!(await req.areas.remove(z.uuid().parse(req.params.id))).length) return missing(res)
    res.sendStatus(204)
  })
  api.patch('/addresses/:id/location', async (req, res) => {
    const id = z.uuid().parse(req.params.id)
    const input = z
      .union([coord.extend({ consent: z.literal(true) }), z.strictObject({ consent: z.literal(false) })])
      .parse(req.body)
    const count =
      await db.$executeRaw`update addresses set latitude=${input.latitude ?? null}::float8,longitude=${input.longitude ?? null}::float8,geocoded_at=${input.consent ? new Date() : null}::timestamptz where id=${id}::uuid and user_id=${req.userId}::uuid`
    if (!count) return missing(res)
    res.sendStatus(204)
  })
  api.use((err, req, res, next) => {
    if (err instanceof z.ZodError)
      return res
        .status(400)
        .json({ message: 'Confira a localização, os filtros e os limites informados.' })
    if ((err.code === 'P2010' && err.meta?.code === '23505') || err.code === 'P2002')
      return res.status(409).json({ message: 'Região já cadastrada.' })
    next(err)
  })
}
