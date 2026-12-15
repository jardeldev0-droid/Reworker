import assert from 'node:assert/strict'
import { Prisma } from '@prisma/client'
import { db } from './db.js'
import { nearbyQuery } from './geoRepository.js'
import { photon } from './geocoder.js'
try {
  const query = nearbyQuery({ latitude: -8, longitude: -35, radiusKm: 10, page: 1, limit: 20 })
  const plan = await db.$queryRaw(Prisma.sql`explain (analyze,buffers) ${query}`)
  console.log(
    plan
      .map((row) => row['QUERY PLAN'])
      .filter((line) => /service_areas|service_centers|Execution Time/.test(line)),
  )
  const [place] = await photon({ q: 'Recife, Pernambuco' })
  assert.ok(place.label.includes('Recife'))
  const [area] = await photon(place)
  assert.ok(area.label)
  console.log('Photon OK', area.label)
} finally {
  await db.$disconnect()
}
