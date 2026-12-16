import test from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import express from 'express'
import cookieParser from 'cookie-parser'
import { linkedinRoutes } from './linkedin.js'

test('LinkedIn validates state, creates a professional and reuses the same identity', async t => {
  const origin = 'http://localhost:5173'
  const path = '/auth/linkedin'
  Object.assign(process.env, {LINKEDIN_CLIENT_ID:'test', LINKEDIN_CLIENT_SECRET:'test-secret',
    LINKEDIN_REDIRECT_URI:origin+path+'/callback'})
  let user
  const db = {
    users: {
      findUnique: async ({where}) => user?.id === where.id ? user : null,
      create: async ({data}) => { assert.ok(!user); user = {...data,is_active:true} },
    },
    $transaction: fn => fn(db),
  }
  const app = express().use(express.json(),cookieParser())
  linkedinRoutes(app,{db,cookie:{path:'/'},origin,issue:async (_,id)=>id,
    setSession:(res,id)=>res.cookie('test',id)})
  const fetch = t.mock.method(globalThis,'fetch',async url=>Response.json(
    url.endsWith('accessToken') ? {access_token:'token'} :
      {sub:'abc',name:'Ana Teste',email:'ana@example.com',email_verified:true}))
  async function flow(data, invalid=false) {
    const agent = request.agent(app)
    const {body} = await agent.post(path+'/start').send(data).expect(200)
    const state = new URL(body.url).searchParams.get('state')
    return agent.get(path+'/callback').query({code:'fake',state:invalid?'bad':state}).expect(302)
  }
  const data = {phone:'81999999999',terms:true}
  assert.match((await flow(data,true)).headers.location,/linkedin=error/)
  assert.equal(fetch.mock.callCount(),0)
  assert.match((await flow({})).headers.location,/linkedin=register/)
  assert.equal((await flow(data)).headers.location,origin+'/professional/onboarding')
  assert.equal(user.role,'PROFESSIONAL')
  assert.equal((await flow({})).headers.location,origin+'/dashboard')
})
