import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID, randomInt } from 'node:crypto'
import request from 'supertest'
import { db } from './db.js'
import { createApp } from './app.js'

test('Autenticação, permissões e proximidade PostGIS com rollback', async (t) => {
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
        await agent.get(api + '/professionals/nearby').expect(401)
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
          if(role==='PROFESSIONAL')Object.assign(data,{cpf:'11144477735',confirmPassword:data.password})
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
            const readPoint = async () => (await tx.$queryRaw`
              select gis.st_x(location::gis.geometry) as lon, gis.st_y(location::gis.geometry) as lat,
                geocoded_at is not null as saved from addresses where id=${address.id}::uuid`)[0]
            assert.deepEqual(await readPoint(), { lon: -35, lat: -8, saved: true })
            await agent.patch(locationUrl).send({ consent: false }).expect(204)
            assert.deepEqual(await readPoint(), { lon: null, lat: null, saved: false })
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
            const { body: a } = await agent.post(areas).send({ ...region, latitude: -8.0032, longitude: -35.0021 }).expect(201)
            assert.equal(a.latitude, -8)
            assert.equal(a.longitude, -35)
            await agent.post(areas).send({ ...region, radiusKm: 0 }).expect(400)
            await agent.post(areas).send({ ...region, radiusKm: 51 }).expect(400)
            await agent.get(areas).expect(200)
            await agent
              .patch(areas + '/' + randomUUID())
              .send({ isActive: false })
              .expect(404)
            await agent
              .patch(areas + '/' + a.id)
              .send({ isActive: false })
              .expect(200)
            const approveFixture=async pro=>{
              await tx.$executeRaw`insert into professional_availability(professional_id,weekday,start_time,end_time) values(${pro}::uuid,1,'08:00','12:00')`
              await tx.$executeRaw`update professional_services set description='Teste' where professional_id=${pro}::uuid`
              await tx.$executeRaw`update professional_profiles set bio='Teste',verification_status='VERIFIED',safety_approved_at=now(),primary_category_id=${categories[0].id}::uuid where id=${pro}::uuid`
            }
            await approveFixture(pid)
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
            assert.equal(rows[0].id, pid)
            assert.equal(rows[0].startingPrice, 30)
            assert.equal(rows[0].latitude, -8)
            assert.equal(rows[0].longitude, -35)
            assert.doesNotMatch(JSON.stringify(rows), /email|cpf|phone|token|password|street/i)
            for (const f of [
              { radiusKm: 1 },
              { minPrice: 31 },
              { experience: 4 },
              { state: 'CE' },
              { city: 'Outra' },
              { availability: 'OFFLINE' },
              { category: randomUUID() },
              { maxPrice: 20 },
              { page: 2, city: 'Teste' },
              { latitude: -8.06, radiusKm: 10 },
            ])
              assert.ok(!(await search(f)).some((p) => p.id === pid))
            for (const f of [
              { radiusKm: 51 },
              { radiusKm: 2 },
              { minPrice: 31, maxPrice: 30 },
              { page: 0 },
              { longitude: -181 },
              { latitude: 91 },
              { longitude: 'Infinity' },
              { city: "x'; DROP TABLE t" },
              { limit: 51 },
            ])
              await agent
                .get(url)
                .query({ ...point, ...f })
                .expect(400)
            // No equador, o raio da geodésica WGS84 é 6.378.137 m.
            const { body: equator } = await agent.post(areas)
              .send({ ...region, latitude: 0, longitude: 0, radiusKm: 50 }).expect(201)
            for (const radiusKm of [1, 3, 5, 10, 20, 50]) {
              for (const offset of [-1, 1]) {
                const meters = radiusKm * 1000 + offset
                const longitude = meters * 180 / (6378137 * Math.PI)
                const result = (await search({ latitude: 0, longitude, radiusKm })).find(p => p.id === pid)
                if (offset > 0) assert.equal(result, undefined)
                else assert.ok(Math.abs(result.distanceMeters - meters) <= 50)
              }
            }
            await agent.delete(areas + '/' + equator.id).expect(204)
            const other = request.agent(app).set('Origin', process.env.FRONTEND_URL)
            const otherEmail = randomUUID() + '@example.invalid'
            emails.push(otherEmail)
            await other.post(api + '/auth/register').send({
              ...data, cpf:'12345678909', email: otherEmail, phone: '+55819' + randomInt(10000000, 99999999),
            }).expect(204)
            const second = (await other.get(api + '/me').expect(200)).body.professional_profiles.id
            await other.patch(areas + '/' + a.id).send({ isActive: false }).expect(404)
            await other.delete(areas + '/' + a.id).expect(404)
            await other.get(areas).expect(200, [])
            await other.post(areas).send({ ...region, latitude: -8.04 }).expect(201)
            await tx.$executeRaw`insert into professional_services(professional_id,category_id,base_price)
              values(${second}::uuid,${categories[0].id}::uuid,40)`
            await approveFixture(second)
            const page = async (n) => (await agent.get(url)
              .query({ ...point, city: 'Teste', page: n, limit: 1 }).expect(200)).body
            assert.equal((await page(1)).hasNext, false)
            await tx.$executeRaw`update professional_profiles set is_published=true,display_name='Teste B',
              experience_years=2,service_city='Teste',service_state='PE',hourly_rate=40 where id=${second}::uuid`
            const firstPage = await page(1)
            const secondPage = await page(2)
            assert.equal(firstPage.items[0].id, pid)
            assert.equal(firstPage.hasNext, true)
            assert.equal(secondPage.items[0].id, second)
            assert.equal(secondPage.items[0].distanceMeters, 3300)
            assert.equal(secondPage.hasNext, false)
            await tx.$executeRaw`update professional_services set is_active=false where professional_id=${second}::uuid`
            assert.equal((await page(1)).hasNext, false)
            await tx.$executeRaw`update professional_services set is_active=true where professional_id=${second}::uuid`
            await tx.$executeRaw`update users set is_active=false where email=${otherEmail}`
            assert.equal((await page(1)).hasNext, false)
            const list = (await agent.get(api + '/professionals').expect(200)).body
            assert.ok(
              list.some(
                (p) =>
                  p.id === me.professional_profiles.id &&
                  p.professional_services[0].category_id === categories[0].id,
              ),
            )
            await agent.delete(areas + '/' + a.id).expect(204)
            assert.equal((await agent.get(api+'/professionals/'+pid)).status,404)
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
      { timeout: 150000 },
    )
  } catch (e) {
    if (e !== rollback) throw e
  }
  assert.equal(await db.users.count({ where: { email: { in: emails } } }), 0)
})
