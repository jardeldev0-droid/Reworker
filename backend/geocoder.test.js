import test from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import request from 'supertest'
import { geoRoutes } from './geo.js'

test('Geocodificação, cache, privacidade e indisponibilidade do provedor', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url) => {
    calls.push(url)
    if (url.searchParams.get('q') === 'Falha') return new Response(null, { status: 503 })
    const feature = {
      geometry: { type: 'Point', coordinates: [-35.123456, -8.123456] },
      properties: { countrycode: 'BR', city: 'Teste', state: 'PE', street: 'Rua de teste' },
    }
    return Response.json({ features: [
      { ...feature, geometry: { type: 'Point', coordinates: [-181, 0] } },
      { ...feature, properties: { countrycode: 'US', city: 'Outra' } },
      feature,
    ] })
  })
  const app = express()
  geoRoutes(app, null)
  const client = request(app)
  const search = await client.get('/location/search').query({ q: 'Teste' }).expect(200)
  assert.deepEqual(search.body, [{ label: 'Rua de teste, Teste, PE', latitude: -8.123, longitude: -35.123 }])
  await client.get('/location/geocode').query({ q: 'teste' }).expect(200, search.body[0])
  for (const q of ['529.982.247-25', '81999999999', 'teste@example.invalid']) {
    await client.get('/location/search').query({ q }).expect(400)
  }
  assert.equal(calls.length, 1)
  await client.get('/location/reverse').query({ latitude: -8.123456, longitude: -35.123456 })
    .expect(200, { label: 'Teste, PE' })
  assert.equal(calls[1].searchParams.get('lat'), '-8.123')
  assert.equal(calls[1].searchParams.get('lon'), '-35.123')
  await client.get('/location/search').query({ q: 'Falha' }).expect(503)
  await client.get('/location/search').query({ q: 'Falha' }).expect(503)
  assert.equal(calls.length, 4)
})
