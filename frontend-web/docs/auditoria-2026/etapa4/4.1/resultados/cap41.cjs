// Etapa 4.1: capturas de Agenda y Citas médicas por ancho + axe + desbordamiento. Uso: node cap41.cjs <origin> <outDir>
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')
const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')
const [origin, OUT] = process.argv.slice(2)
fs.mkdirSync(OUT, { recursive: true })
const API = 'http://127.0.0.1:8010/api'
const WIDTHS = [375, 768, 1024, 1280, 1440, 1920]
const H = { 375: 812, 768: 1024, 1024: 768, 1280: 800, 1440: 900, 1920: 1080 }
const NOW = new Date('2026-11-25T10:30:00-05:00')
const report = { origin, fecha: new Date().toISOString(), axe: {}, layout: {}, errors: [], http5xx: [] }
const tokens = {}
async function token(user) {
  if (tokens[user]) return tokens[user]
  const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ username: user, password: process.env.QA_PASSWORD }) }).then((x) => x.json())
  return (tokens[user] = r.access_token)
}
const settle = async (page, ms = 700) => { await page.waitForLoadState('networkidle').catch(() => {}); await page.waitForTimeout(ms) }
const freeze = (page) => page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}' })
async function axe(page, key) {
  await page.addScriptTag({ content: axeSource })
  report.axe[key] = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map((v) => ({ id: v.id, nodes: v.nodes.length, target: v.nodes[0]?.target?.join(' ') })))
}
async function layout(page, key) {
  report.layout[key] = await page.evaluate(() => {
    const small = [...document.querySelectorAll('main *, [role=dialog] *, aside *')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && e.getClientRects().length && parseFloat(getComputedStyle(e).fontSize) < 12)
    const main = document.querySelector('main')
    return { overflow: document.documentElement.scrollWidth > innerWidth, scrollWidth: document.documentElement.scrollWidth, innerWidth, docHeight: document.documentElement.scrollHeight, mainHeight: main?.scrollHeight, menor12px: small.length }
  })
}
async function shot(page, key, full = true) {
  await freeze(page); await page.waitForTimeout(120)
  await page.screenshot({ path: path.join(OUT, `${key}.png`), fullPage: full })
  await layout(page, key); await axe(page, key)
}
async function newPage(browser, role, w) {
  const context = await browser.newContext({ viewport: { width: w, height: H[w] }, locale: 'es-EC', timezoneId: 'America/Guayaquil' })
  await context.clock.setFixedTime(NOW)
  const tk = await token(role)
  await context.addInitScript((t) => { if (!sessionStorage.getItem('clinic.access_token')) sessionStorage.setItem('clinic.access_token', t) }, tk)
  const page = await context.newPage()
  page.on('pageerror', (e) => report.errors.push(`${role} ${w} ${e.message}`))
  page.on('response', (r) => { if (r.status() >= 500) report.http5xx.push(`${r.status()} ${r.url()}`) })
  return { context, page }
}
const esc = (page) => page.keyboard.press('Escape').then(() => page.waitForTimeout(450))

;(async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  for (const w of WIDTHS) {
    const { context, page } = await newPage(browser, 'doctora', w)
    const deep = w === 375 || w === 1440 || w === 768
    // AGENDA
    await page.goto(`${origin}/agenda`); await settle(page)
    await shot(page, `agenda-${w}`)
    if (deep) {
      await page.reload(); await settle(page)
      await page.getByRole('button', { name: 'Abrir selector de año, mes y día' }).click(); await page.waitForTimeout(350)
      await shot(page, `agenda-${w}-selector-anios`, false)
      await page.getByRole('button', { name: '2026', exact: true }).click(); await page.waitForTimeout(350)
      await shot(page, `agenda-${w}-selector-meses`, false)
      await page.reload(); await settle(page)
      await page.getByRole('button', { name: /^Seleccionar 25 de noviembre/ }).click(); await page.waitForTimeout(450)
      await shot(page, `agenda-${w}-dialogo-agendar`, false)
      await page.getByRole('button', { name: 'Guardar cita' }).click(); await page.waitForTimeout(200)
      await shot(page, `agenda-${w}-dialogo-agendar-validacion`, false)
      await esc(page)
      const more = page.getByRole('button', { name: /^Más opciones para/ }).first()
      await more.scrollIntoViewIfNeeded(); await more.click(); await page.waitForTimeout(200)
      await shot(page, `agenda-${w}-menu-registro`, false)
      await page.getByRole('button', { name: 'Editar', exact: true }).click(); await page.waitForTimeout(450)
      await shot(page, `agenda-${w}-dialogo-editar`, false)
      await esc(page)
      await more.click(); await page.getByRole('button', { name: 'Eliminar', exact: true }).click(); await page.waitForTimeout(450)
      await shot(page, `agenda-${w}-dialogo-eliminar`, false)
      await esc(page)
    }
    // CITAS MÉDICAS
    await page.goto(`${origin}/citas-medicas`); await settle(page)
    await shot(page, `citas-${w}`)
    if (deep) {
      await page.reload(); await settle(page)
      await page.getByRole('button', { name: 'Ver detalles' }).first().click(); await page.waitForTimeout(500)
      await shot(page, `citas-${w}-detalle-completada`, false)
      await esc(page)
      const prog = page.locator('[data-appointment-id]').filter({ hasText: 'Programada' }).first()
      await prog.getByRole('button', { name: 'Ver detalles' }).click(); await page.waitForTimeout(500)
      await shot(page, `citas-${w}-detalle-programada`, false)
      await page.getByRole('button', { name: 'Cancelar cita' }).click(); await page.waitForTimeout(450)
      await shot(page, `citas-${w}-dialogo-cancelar`, false)
      await esc(page)
      await page.getByRole('region', { name: 'Detalles de la cita' }).getByRole('button', { name: /datos clínicos/ }).first().click(); await page.waitForTimeout(450)
      await shot(page, `citas-${w}-dialogo-datos-clinicos`, false)
      await esc(page); await esc(page)
      await prog.getByRole('button', { name: /^Opciones de cita para/ }).click(); await page.waitForTimeout(200)
      await page.getByRole('button', { name: 'Editar cita' }).click(); await page.waitForTimeout(450)
      await shot(page, `citas-${w}-dialogo-reprogramar`, false)
      await esc(page)
      await page.getByRole('tab', { name: /Solicitudes pendientes/ }).click(); await page.waitForTimeout(400)
      await shot(page, `citas-${w}-solicitudes`)
      await page.getByRole('button', { name: 'Programar', exact: true }).first().click(); await page.waitForTimeout(450)
      await shot(page, `citas-${w}-dialogo-programar`, false)
      await esc(page)
      if (w === 1440) {
        await page.getByRole('tab', { name: /Citas registradas/ }).click()
        await page.getByLabel('Buscar paciente').fill('zzz'); await page.waitForTimeout(250)
        await shot(page, `citas-${w}-vacio`)
      }
    }
    await context.close()
  }
  // Estados de carga / error a 1440
  for (const [view, key] of [['/agenda', 'agenda'], ['/citas-medicas', 'citas']]) {
    const { context, page } = await newPage(browser, 'doctora', 1440)
    await page.route('**/api/agenda**', (r) => new Promise((res) => setTimeout(res, 4000)).then(() => r.abort()))
    await page.goto(`${origin}${view}`); await page.waitForTimeout(900)
    await shot(page, `${key}-1440-cargando`, false)
    await page.waitForTimeout(4200)
    await shot(page, `${key}-1440-error`, false)
    await context.close()
  }
  // Asistente: sin permiso
  for (const w of [375, 1440]) {
    const { context, page } = await newPage(browser, 'asistente', w)
    for (const [view, key] of [['/agenda', 'agenda'], ['/citas-medicas', 'citas']]) { await page.goto(`${origin}${view}`); await settle(page); await shot(page, `asistente-${w}-${key}`, false) }
    await context.close()
  }
  await browser.close()
  fs.writeFileSync(path.join(OUT, 'reporte.json'), JSON.stringify(report, null, 1))
  const ax = Object.entries(report.axe).filter(([, v]) => v.length)
  console.log('capturas', Object.keys(report.layout).length, 'axe con violaciones', ax.length, JSON.stringify(ax).slice(0, 900))
  console.log('overflow', Object.entries(report.layout).filter(([, v]) => v.overflow).map(([k]) => k).join(','))
  console.log('errores', report.errors.length, report.errors.slice(0, 5).join(' | '), '5xx', report.http5xx.length)
})().catch((e) => { console.error(e); fs.writeFileSync(path.join(OUT, 'reporte.json'), JSON.stringify(report, null, 1)); process.exit(1) })
