import { once } from 'node:events'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { readFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import express from 'express'
import { db } from './db.js'


async function exercise() {
  const wait = async selector => {
    for (let i = 0; i < 100; i++) {
      const el = document.querySelector(selector)
      if (el) return el
      await new Promise(resolve => setTimeout(resolve, 100))
    }
    throw Error(selector)
  }
  const email = crypto.randomUUID() + '@example.invalid'
  const password = crypto.randomUUID()
  try {
    const form = (await wait('[name=role]')).form
    const fields = form.elements
    fields.namedItem('name').value = 'Teste Navegador'
    fields.email.value = email
    fields.phone.value = '819' + Math.floor(Math.random()*90000000+10000000)
    document.querySelector('[name=role][value=PROFESSIONAL]').click()
    fields.password.value = password
    fields.terms.checked = true
    form.requestSubmit()
    const category = await wait('[name=categories]')
    category.checked = true
    category.form.requestSubmit()
    await wait('.settingsgrid form [role=status]:not(:empty)')
    document.querySelector('nav a[href="/profissionais"]').click()
    await wait('.empty, .professional a')
    if (document.body.innerText.includes('Teste Navegador')) throw Error('catalog')
    document.querySelector('.sidebottom button[aria-label="Sair"]').click()
    const login = (await wait('[name=identifier]')).form
    login.elements.identifier.value = email
    login.elements.password.value = password
    login.requestSubmit()
    await wait('.topgrid')
    document.querySelector('nav a[href="/servicos"]').click()
    await wait('.catalog .card')
    document.title = 'PASS-' + document.querySelectorAll('.catalog .card').length
  } catch (error) {
    document.title = 'FAIL-' + error.message
  }
}

test('Fluxo local pelo Edge com rollback', async t => {
  t.after(() => db.$disconnect())
  const rollback = new Error('rollback')
  const browser = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
  const html = readFileSync('../dist/index.html','utf8').replace('</body>',
    '<script>window.addEventListener("load", ' + exercise.toString() + ')</script></body>')
  await assert.rejects(db.$transaction(async tx => {
    const front = express()
    const web = front.listen(0,'localhost')
    await once(web,'listening')
    process.env.FRONTEND_URL = 'http://localhost:' + web.address().port
    const { createApp } = await import('./app.js')
    const api = createApp(new Proxy(tx, { get(target, key) {
      return key === '$transaction' ? fn => fn(tx) : target[key]
    }}))
    const server = api.listen(0,'localhost')
    await once(server,'listening')
    const bridge = '<script>const originalFetch=window.fetch;window.fetch=(url,options)=>originalFetch(String(url).replace(' + JSON.stringify('http://localhost:3333/api/v1') + ', ' + JSON.stringify('http://localhost:' + server.address().port + '/api/v1') + '),options)</script>'
    front.get('/cadastro', (req, res) => res.send(html.replace('<head>', '<head>'+bridge)))
    front.use(express.static('../dist'))
    const servers = [web,server]
    try {
      const {stdout} = await promisify(execFile)(browser, [
        '--headless','--no-first-run','--user-data-dir='+mkdtempSync(join(tmpdir(),'rw-test-')),
        '--dump-dom','--virtual-time-budget=60000',process.env.FRONTEND_URL + '/cadastro',
      ], {timeout:60000,windowsHide:true})
      const result = stdout.match(/<title>(.*?)<\/title>/)?.[1] || ''
      assert.match(result, /^PASS-[1-9]/)
      console.log(result)
      throw rollback
    } finally {
      for (const server of servers) server.close()
    }
  }, { timeout: 90000 }), e => {
    if (e !== rollback) throw e
    return true
  })
})
