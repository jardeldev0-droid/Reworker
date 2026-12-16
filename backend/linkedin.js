import { createHash, randomUUID } from 'node:crypto'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { registrationFields as registration } from './validation.js'

const start = z.union([z.strictObject({}), registration.pick({ phone: true, terms: true })])

// App-specific UUIDv8. Never merge accounts by email.
function professionalId(client, subject) {
  const bytes = createHash('sha256').update(JSON.stringify(['linkedin', client, subject])).digest()
  bytes[6] = (bytes[6] & 15) | 128
  bytes[8] = (bytes[8] & 63) | 128
  const hex = bytes.toString('hex', 0, 16)
  return [hex.slice(0,8), hex.slice(8,12), hex.slice(12,16), hex.slice(16,20), hex.slice(20)].join('-')
}

async function requestJson(url, options) {
  const response = await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(10000) })
  if (!response.ok) throw new Error('LinkedIn')
  return response.json()
}

export function linkedinRoutes(api, { db, cookie, origin, issue, setSession }) {
  const { LINKEDIN_CLIENT_ID: client_id, LINKEDIN_CLIENT_SECRET: client_secret,
    LINKEDIN_REDIRECT_URI: redirect_uri } = process.env
  const enabled = client_id && client_secret && redirect_uri
  api.post('/auth/linkedin/start', (req, res) => {
    if (!enabled) return res.status(503).json({ message: 'LinkedIn ainda não configurado. Use o e-mail.' })
    const data = start.parse(req.body)
    const state = randomUUID()
    res.cookie('rw_linkedin', jwt.sign({ state, ...data }, client_secret, { expiresIn: '10m' }),
      { ...cookie, maxAge: 600000 })
    const params = new URLSearchParams({ response_type: 'code', client_id, redirect_uri,
      scope: 'openid profile email', state })
    res.json({ url: 'https://www.linkedin.com/oauth/v2/authorization?' + params })
  })

  api.get('/auth/linkedin/callback', async (req, res) => {
    let page = '/login'
    const fail = reason => res.redirect(origin + page + '?linkedin=' + reason)
    res.clearCookie('rw_linkedin', cookie)
    if (!enabled) return fail('error')
    try {
      const flow = jwt.verify(req.cookies.rw_linkedin, client_secret, { algorithms: ['HS256'] })
      if (flow.terms) page = '/cadastro'
      if (!flow.state || flow.state !== req.query.state || typeof req.query.code !== 'string')
        return fail('error')
      const token = await requestJson('https://www.linkedin.com/oauth/v2/accessToken', {
        method: 'POST', body: new URLSearchParams({ grant_type: 'authorization_code',
          code: req.query.code, redirect_uri, client_id, client_secret }),
      })
      const access = z.string().min(1).parse(token.access_token)
      const info = await requestJson('https://api.linkedin.com/v2/userinfo', {
        headers: { Authorization: 'Bearer ' + access },
      })
      const id = professionalId(client_id, z.string().min(1).parse(info.sub))
      const existing = await db.users.findUnique({ where: { id }, select: { role: true, is_active: true } })
      if (existing) {
        if (!existing.is_active || existing.role !== 'PROFESSIONAL') return fail('error')
        setSession(res, await issue(db, id))
        return res.redirect(origin + '/dashboard')
      }
      if (!flow.terms) return fail('register')
      if (info.email_verified !== true || !info.email) return fail('email')
      const contact = registration.pick({ name: true, email: true }).parse({name: info.name, email: info.email})
      const password_hash = await bcrypt.hash(randomUUID(), 12)
      const session = await db.$transaction(async tx => {
        await tx.users.create({ data: { id, ...contact, phone: flow.phone, password_hash,
          role: 'PROFESSIONAL', email_verified_at: new Date(), terms_accepted_at: new Date(),
          terms_version: 'school-v2', user_preferences: { create: {} }, professional_profiles: { create: {} },
        }, select: { id: true } })
        return issue(tx, id)
      })
      setSession(res, session)
      return res.redirect(origin + '/professional/onboarding')
    } catch (error) {
      return fail(error.code === 'P2002' ? 'duplicate' : 'error')
    }
  })
}
