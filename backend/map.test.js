import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import express from 'express'
import { once } from 'node:events'
test('Mapa e lista com dados sintéticos locais', async (t) => {
  const web = express()
    .use(express.static('../dist'))
    .get('/dashboard', (_, res) => res.sendFile('index.html', { root: '../dist' }))
    .listen(0, 'localhost')
  t.after(() => web.close())
  await once(web, 'listening')
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  t.after(() => browser.close())
  const point = { latitude: -8.01, longitude: -35 }
  const page = await browser.newPage({
    geolocation: point,
    permissions: ['geolocation'],
    viewport: { width: 1366, height: 900 },
  })
  page.setDefaultTimeout(7000)
  page.on('pageerror', (e) => console.error(e.message))
  const items = Array.from({ length: 12 }, (_, i) => ({
    ...point,
    latitude: i === 0 ? -8.03 : -8,
    id: String(i),
    categories: ['Teste'],
    availability: 'AVAILABLE',
    name: 'Teste ' + i,
    distanceMeters: i === 0 ? 0 : 1100,
    city: 'Teste',
    state: 'PE',
  }))
  await page.route('https://tile.openstreetmap.org/**', (route) => route.abort())
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname.split('/').pop()
    const json = {
      me: { id: 'test', name: 'Teste', role: 'CLIENT' },
      categories: [],
      search: [{ ...point, label: 'Teste manual' }],
      reverse: { label: 'Teste reverso' },
      nearby: { items },
    }[path]
    return route.fulfill({
      json,
      headers: {
        'Access-Control-Allow-Origin': new URL(page.url()).origin,
        'Access-Control-Allow-Credentials': 'true',
      },
    })
  })
  await page.goto('http://localhost:' + web.address().port + '/dashboard')
  const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
  await page.getByText('≈ Teste reverso').waitFor()
  await page.locator('.marker-cluster').first().waitFor()
  await page.locator('.professional-marker').first().click()
  await page.locator('.professional.highlighted').waitFor()
  await page.locator('.professional.highlighted').getByText(/menos de 100 m/).waitFor()
  await page.locator('.leaflet-popup-content').filter({ hasText: 'menos de 100 m' }).waitFor()
  await page.getByRole('button', { name: 'Ver no mapa' }).nth(1).click()
  await page.locator('.leaflet-popup-content').filter({ hasText: 'Teste 1 ·' }).waitFor()
  await page.locator('.map-box [role=alert]').waitFor()
  await page.locator('.geo input[type=search]').fill('Teste')
  await click('Teste manual')
  assert.equal(await page.getByRole('button', { name: /área neste dispositivo/i }).count(), 0)
  await click('Centralizar na minha localização')
  await page.getByText('≈ Teste reverso').waitFor()
  for (const [width, theme] of [
    [1024, 'dark'],
    [375, 'light'],
  ]) {
    await page.setViewportSize({ width, height: 800 })
    await page.evaluate((theme) => (document.documentElement.dataset.theme = theme), theme)
    assert.equal(
      await page.locator('.leaflet-tile-pane').evaluate((el) => getComputedStyle(el).filter === 'none'),
      theme === 'light',
    )
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  await click('Lista')
  await page.locator('.professional').first().waitFor()
  await click('Mapa')
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition: (_, err) => err({ code: 1 }) },
    }),
  )
  await click('Centralizar na minha localização')
  await page.getByText(/Permissão negada/).waitFor()
})
