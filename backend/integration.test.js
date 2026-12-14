import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID, randomInt } from 'node:crypto'
import request from 'supertest'
import { db } from './db.js'
import { createApp } from './app.js'

test('Etapa 02 no Supabase com rollback', async t => {
  t.after(() => db.$disconnect())
  const rollback = new Error('rollback')
  const emails = []
  try {
    await db.$transaction(async tx => {
      const app = createApp(new Proxy(tx, {
        get(target, key) {
          if (key === '$transaction') return fn => fn(tx)
          return target[key]
        },
      }))
      const agent = request.agent(app).set('Origin', process.env.FRONTEND_URL)
      const api = '/api/v1'
      await agent.get(api + '/me').expect(401)
      for (const role of ['CLIENT', 'PROFESSIONAL']) {
        const email = randomUUID() + '@example.invalid'
        emails.push(email)
        const data = {
          email, name: 'Teste temporário', role, terms: true, password: randomUUID(),
          phone: '+55819' + randomInt(10000000,99999999),
          ...(role === 'CLIENT' ? { cpf: '529.982.247-25' } : {}),
        }
        await agent.post(api + '/auth/register').send({...data, terms:false}).expect(400)
        await agent.post(api + '/auth/register').send(data).expect(204)
        const me = (await agent.get(api + '/me').expect(200)).body
        assert.equal(me.role, role)
        assert.ok(me.client_profiles || me.professional_profiles)
        assert.ok(!('password_hash' in me))
        const categories = (await agent.get(api + '/categories').expect(200)).body
        assert.ok(categories.length)
        const changes = { name: 'Nome editado', phone: data.phone }
        if (role === 'PROFESSIONAL') Object.assign(changes, {
          bio: 'Teste', availability: 'AVAILABLE', categories: [categories[0].id],
        })
        const updated = (await agent.patch(api + '/me').send(changes).expect(200)).body
        assert.equal(updated.name, changes.name)
        if (role === 'PROFESSIONAL') {
          const list = (await agent.get(api + '/professionals').expect(200)).body
          assert.ok(list.some(p => p.id === me.professional_profiles.id &&
            p.professional_services[0].category_id === categories[0].id))
        }
        await agent.post(api + '/auth/refresh').expect(204)
        await agent.get(api + '/me').expect(200)
        await agent.post(api + '/auth/logout').expect(204)
        await agent.get(api + '/me').expect(401)
        await agent.post(api + '/auth/login').send({identifier:data.cpf || email,password:data.password}).expect(204)
        await agent.get(api + '/me').expect(200)
        await agent.post(api + '/auth/logout').expect(204)
        console.log(role, categories.length, 'categorias')
      }
      throw rollback
    }, {timeout:90000})
  } catch (e) {
    if (e !== rollback) throw e
  }
  assert.equal(await db.users.count({ where: {email: {in: emails}} }),0)
})
