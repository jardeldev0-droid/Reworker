import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID, randomInt } from 'node:crypto'
import request from 'supertest'
import { db } from './db.js'
import { createApp } from './app.js'

test('Etapa 02 no Supabase com rollback', async (t) => {
  t.after(() => db.$disconnect())
  const rollback = new Error('rollback')
  const emails = []
  let locationUrl
  try {
    await db.$transaction(
      async (tx) => {
        const app = createApp(
          new Proxy(tx, {
            get(target, key) {
              if (key === '$transaction') return (fn) => fn(tx)
              return target[key]
            },
          }),
        )
        const agent = request.agent(app).set('Origin', process.env.FRONTEND_URL)
        const api = '/api/v1'
        await agent.get(api + '/me').expect(401)
        for (const role of ['CLIENT', 'PROFESSIONAL']) {
          const email = randomUUID() + '@example.invalid'
          emails.push(email)
          const data = {
            email,
            name: 'Teste temporário',
            role,
            terms: true,
            password: randomUUID(),
            phone: '+55819' + randomInt(10000000, 99999999),
            ...(role === 'CLIENT' ? { cpf: '529.982.247-25' } : {}),
          }
          await agent
            .post(api + '/auth/register')
            .send({ ...data, terms: false })
            .expect(400)
          await agent
            .post(api + '/auth/register')
            .send(data)
            .expect(204)
          const me = (await agent.get(api + '/me').expect(200)).body
          assert.equal(me.role, role)
          assert.ok(me.client_profiles || me.professional_profiles)
          assert.ok(!('password_hash' in me))
          const categories = (await agent.get(api + '/categories').expect(200)).body
          assert.ok(categories.length)
          const changes = { name: 'Nome editado', phone: data.phone }
          if (role === 'PROFESSIONAL')
            Object.assign(changes, {
              bio: 'Teste',
              availability: 'AVAILABLE',
              categories: [categories[0].id],
            })
          const updated = (
            await agent
              .patch(api + '/me')
              .send(changes)
              .expect(200)
          ).body
          assert.equal(updated.name, changes.name)
          const areas = api + '/professionals/me/service-areas'
          if (role === 'CLIENT') {
            await agent.get(areas).expect(403)
            const address = await tx.addresses.create({
              data: {
                user_id: me.id,
                city: 'Teste',
                state: 'PE',
                zip_code: '00000000',
                street: 'Teste',
                number: '1',
                neighborhood: 'Teste',
              },
            })
            locationUrl = api + '/addresses/' + address.id + '/location'
            const coords = { latitude: -8, longitude: -35 }
            await agent.patch(locationUrl).send(coords).expect(400)
            await agent
              .patch(locationUrl)
              .send({ ...coords, consent: true })
              .expect(204)
            await agent.patch(locationUrl).send({ consent: false }).expect(204)
            await agent
              .get(api + '/location/search')
              .query({ q: 'teste@example.invalid' })
              .expect(400)
          } else await agent.patch(locationUrl).send({ consent: false }).expect(404)
          if (role === 'PROFESSIONAL') {
            const pid = me.professional_profiles.id
            const url = api + '/professionals/nearby'
            const point = { latitude: -8.01, longitude: -35 }
            const region = { latitude: -8, longitude: -35, city: 'Teste', state: 'PE', radiusKm: 5 }
            const { body: a } = await agent.post(areas).send(region).expect(201)
            await agent.get(areas).expect(200)
            await agent
              .patch(areas + '/' + randomUUID())
              .send({ isActive: false })
              .expect(404)
            await agent
              .patch(areas + '/' + a.id)
              .send({ isActive: false })
              .expect(200)
            await tx.$executeRaw`update professional_profiles set is_published=true,display_name='Teste',experience_years=3,service_city='Teste',service_state='PE',hourly_rate=30 where id=${pid}::uuid`
            await tx.$executeRaw`update professional_services set base_price=30 where professional_id=${pid}::uuid`
            await agent
              .get(api + '/professionals/map')
              .query(point)
              .expect(200)
            const search = async (filters) =>
              (
                await agent
                  .get(url)
                  .query({ ...point, ...filters })
                  .expect(200)
              ).body.items
            assert.ok(!(await search({})).some((p) => p.id === pid))
            await agent
              .patch(areas + '/' + a.id)
              .send({ isActive: true })
              .expect(200)
            const rows = await search({
              category: categories[0].id,
              city: 'Teste',
              state: 'PE',
              minPrice: 25,
              maxPrice: 35,
              availability: 'AVAILABLE',
              experience: 2,
              limit: 1,
            })
            assert.equal(rows[0].distanceMeters, 1100)
            assert.doesNotMatch(JSON.stringify(rows), /email|cpf|phone|token|password|street/i)
            for (const f of [
              { radiusKm: 1 },
              { maxPrice: 20 },
              { page: 2, city: 'Teste' },
              { latitude: -8.06, radiusKm: 10 },
            ])
              assert.ok(!(await search(f)).some((p) => p.id === pid))
            for (const f of [
              { radiusKm: 51 },
              { latitude: 91 },
              { longitude: 'Infinity' },
              { city: "x'; DROP TABLE t" },
              { limit: 51 },
            ])
              await agent
                .get(url)
                .query({ ...point, ...f })
                .expect(400)
            await agent.delete(areas + '/' + a.id).expect(204)
            const list = (await agent.get(api + '/professionals').expect(200)).body
            assert.ok(
              list.some(
                (p) =>
                  p.id === me.professional_profiles.id &&
                  p.professional_services[0].category_id === categories[0].id,
              ),
            )
          }
          await agent.post(api + '/auth/refresh').expect(204)
          await agent.get(api + '/me').expect(200)
          await agent.post(api + '/auth/logout').expect(204)
          await agent.get(api + '/me').expect(401)
          await agent
            .post(api + '/auth/login')
            .send({ identifier: data.cpf || email, password: data.password })
            .expect(204)
          await agent.get(api + '/me').expect(200)
          await agent.post(api + '/auth/logout').expect(204)
          console.log(role, categories.length, 'categorias')
        }
        throw rollback
      },
      { timeout: 90000 },
    )
  } catch (e) {
    if (e !== rollback) throw e
  }
  assert.equal(await db.users.count({ where: { email: { in: emails } } }), 0)
})
