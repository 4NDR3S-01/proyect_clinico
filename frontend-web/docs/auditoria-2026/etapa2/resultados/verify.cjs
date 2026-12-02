// Verificación Etapa 2: capturas línea base (5181) vs actual (5180), axe, flujos y catálogo del sistema de diseño.
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')
const { PNG } = require('pngjs')
const pixelmatch = require('pixelmatch')
const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')

const OUT = process.argv[2]
const SHOTS = path.join(OUT, 'visual')
fs.mkdirSync(SHOTS, { recursive: true })
const ORIGINS = { antes: 'http://127.0.0.1:5181', despues: 'http://127.0.0.1:5180' }
const API = 'http://127.0.0.1:8010/api'
const WIDTHS = [{ w: 1440, h: 900 }, { w: 390, h: 844 }]

async function patientId() {
  const login = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ username: 'doctora', password: process.env.QA_PASSWORD }) }).then((r) => r.json())
  const list = await fetch(`${API}/pacientes`, { headers: { Accept: 'application/json', Authorization: `Bearer ${login.access_token}` } }).then((r) => r.json())
  const rows = list.data?.data ?? list.data
  return rows.find((p) => p.codigo_paciente === '002').id
}

async function settle(page) {
  await page.waitForLoadState('networkidle').catch(() => {})
  await page.waitForTimeout(700)
  await page.evaluate(() => document.fonts?.ready)
}

async function login(page, origin) {
  await page.goto(`${origin}/acceso`)
  await page.fill('#username', 'doctora')
  await page.fill('#password', process.env.QA_PASSWORD)
  await page.click('button[type="submit"]')
  await page.waitForURL((url) => !url.pathname.startsWith('/acceso'), { timeout: 20000 })
  await settle(page)
}

function diff(a, b, name) {
  const A = PNG.sync.read(fs.readFileSync(a)); const B = PNG.sync.read(fs.readFileSync(b))
  const width = Math.min(A.width, B.width); const height = Math.min(A.height, B.height)
  const crop = (img) => { const out = new PNG({ width, height }); PNG.bitblt(img, out, 0, 0, width, height, 0, 0); return out }
  const out = new PNG({ width, height })
  const changed = pixelmatch(crop(A).data, crop(B).data, out.data, width, height, { threshold: 0.1 })
  const ratio = changed / (width * height)
  if (changed > 0) fs.writeFileSync(path.join(SHOTS, `diff-${name}.png`), PNG.sync.write(out))
  return { name, changedPixels: changed, percent: +(ratio * 100).toFixed(3), sizeAntes: `${A.width}x${A.height}`, sizeDespues: `${B.width}x${B.height}` }
}

;(async () => {
  const pid = await patientId()
  const views = ['/inicio', '/acceso', '/', '/agenda', '/citas-medicas', '/actividades', '/caja', '/pacientes', '/servicios', '/usuarios', '/configuracion', '/reportes', `/pacientes/${pid}/historial`, `/pacientes/${pid}/diagnosticos/odontograma`, `/pacientes/${pid}/radiografias`]
  const slug = (v) => (v === '/' ? 'dashboard' : v.replace(/^\//, '').replace(pid, 'P').replace(/\//g, '-'))
  const browser = await chromium.launch({ channel: 'chrome' })
  const report = { fecha: new Date().toISOString(), visual: [], axe: {}, flows: {}, console: { errors: [], http5xx: [] }, catalogo: {} }

  for (const [label, origin] of Object.entries(ORIGINS)) {
    for (const { w, h } of WIDTHS) {
      const context = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce', locale: 'es-EC', timezoneId: 'America/Guayaquil' })
      const page = await context.newPage()
      page.on('console', (m) => { if (m.type() === 'error' && label === 'despues') report.console.errors.push(`${w}: ${m.text().slice(0, 160)}`) })
      page.on('pageerror', (e) => report.console.errors.push(`${label} ${w} pageerror: ${e.message}`))
      page.on('response', (r) => { if (r.status() >= 500) report.console.http5xx.push(`${label} ${r.status()} ${r.url()}`) })
      for (const view of views) {
        if (view === '/acceso' || view === '/inicio') { await context.clearCookies(); await page.goto(`${origin}${view}`); await page.evaluate(() => { localStorage.clear(); sessionStorage.clear() }); await page.goto(`${origin}${view}`); await settle(page) }
        else {
          if (!(await page.evaluate(() => Object.keys(localStorage).length + Object.keys(sessionStorage).length))) await login(page, origin)
          await page.goto(`${origin}${view}`); await settle(page)
        }
        await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}' })
        const file = path.join(SHOTS, `${label}-${w}-${slug(view)}.png`)
        await page.screenshot({ path: file, fullPage: true })
        if (w === 1440) {
          await page.addScriptTag({ content: axeSource })
          const res = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map((v) => ({ id: v.id, nodes: v.nodes.length })))
          ;(report.axe[label] ??= {})[slug(view)] = res
        }
      }
      await context.close()
    }
  }
  for (const { w } of WIDTHS) for (const view of views) report.visual.push(diff(path.join(SHOTS, `antes-${w}-${slug(view)}.png`), path.join(SHOTS, `despues-${w}-${slug(view)}.png`), `${w}-${slug(view)}`))

  // Flujos funcionales sobre la versión actual.
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  const origin = ORIGINS.despues
  await login(page, origin)
  const flows = report.flows

  await page.goto(`${origin}/pacientes`); await settle(page)
  const nav = page.getByRole('navigation', { name: 'Páginas de pacientes' })
  flows.pacientesPaginacion = { texto: (await nav.textContent()).trim(), anteriorDeshabilitado: await nav.getByRole('button', { name: 'Anterior' }).isDisabled(), siguienteDeshabilitado: await nav.getByRole('button', { name: 'Siguiente' }).isDisabled() }
  const search = page.getByRole('searchbox', { name: 'Buscar pacientes' })
  await search.fill('Lucía'); await page.waitForTimeout(900); await settle(page)
  flows.pacientesBusqueda = { resultado: (await page.getByText(/paciente(s)? encontrado/).first().textContent().catch(() => null)), filas: await page.locator('a.admin-patient-row').count() }
  await page.screenshot({ path: path.join(OUT, 'flujos', 'pacientes-busqueda.png').replace(/\\/g, '/'), fullPage: false }).catch(async () => { fs.mkdirSync(path.join(OUT, 'flujos'), { recursive: true }); await page.screenshot({ path: path.join(OUT, 'flujos', 'pacientes-busqueda.png') }) })

  await page.goto(`${origin}/citas-medicas`); await settle(page)
  flows.citasEstados = await page.locator('.admin-pill').evaluateAll((els) => els.slice(0, 6).map((e) => ({ texto: e.textContent, clase: e.className })))

  await page.goto(`${origin}/usuarios`); await settle(page)
  const opener = page.getByRole('button', { name: /Crear (cuenta de )?asistente/ }).first()
  await opener.focus(); await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Crear cuenta de asistente' })
  await dialog.waitFor()
  fs.mkdirSync(path.join(OUT, 'flujos'), { recursive: true })
  await page.screenshot({ path: path.join(OUT, 'flujos', 'modal-crear-asistente.png') })
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  flows.modalRetornoFoco = { cerrado: (await dialog.count()) === 0, focoEnDisparador: await opener.evaluate((el) => el === document.activeElement) }
  flows.botonesDestructivos = await page.locator('.admin-danger, .admin-danger-outline, .admin-danger-ghost').evaluateAll((els) => els.slice(0, 4).map((e) => ({ texto: e.textContent.trim(), color: getComputedStyle(e).color, fondo: getComputedStyle(e).backgroundColor, borde: getComputedStyle(e).borderColor })))

  // Foco visible con teclado en un botón primario.
  await page.goto(`${origin}/pacientes`); await settle(page)
  for (let i = 0; i < 40; i += 1) { await page.keyboard.press('Tab'); const isSearch = await page.evaluate(() => document.activeElement?.id === 'patient-search'); if (isSearch) break }
  flows.focoBuscador = await page.evaluate(() => { const s = getComputedStyle(document.activeElement); return { id: document.activeElement.id, outline: `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`, halo: s.boxShadow } })

  // Catálogo del sistema de diseño (solo desarrollo).
  for (const { w, h } of WIDTHS) {
    await page.setViewportSize({ width: w, height: h })
    await page.goto(`${origin}/design-system.html`); await settle(page)
    await page.screenshot({ path: path.join(OUT, `catalogo-${w}.png`), fullPage: true })
    report.catalogo[`overflow${w}`] = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.addScriptTag({ content: axeSource })
  report.catalogo.axe = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } })).violations.map((v) => ({ id: v.id, nodes: v.nodes.length, ejemplo: v.nodes[0]?.target })))
  const recargar = page.getByRole('button', { name: 'Recargar' })
  await recargar.focus(); await page.waitForTimeout(200)
  report.catalogo.tooltip = { visible: await page.getByRole('tooltip').isVisible(), descripcion: await recargar.evaluate((el) => el.getAttribute('aria-describedby')) }
  await recargar.screenshot({ path: path.join(OUT, 'catalogo-tooltip-foco.png') }).catch(() => {})
  await page.getByRole('tooltip').locator('xpath=..').screenshot({ path: path.join(OUT, 'catalogo-tooltip.png') }).catch(() => {})
  await page.keyboard.press('Escape')
  report.catalogo.tooltipEscape = (await page.getByRole('tooltip').count()) === 0
  const abrir = page.getByRole('button', { name: 'Abrir modal' })
  await abrir.click(); await page.waitForTimeout(400)
  await page.screenshot({ path: path.join(OUT, 'catalogo-modal.png') })
  await page.keyboard.press('Escape'); await page.waitForTimeout(200)
  report.catalogo.modalFoco = await abrir.evaluate((el) => el === document.activeElement)
  await context.close()
  await browser.close()
  fs.writeFileSync(path.join(OUT, 'verificacion-etapa2.json'), JSON.stringify(report, null, 2))
  console.log(JSON.stringify({ visual: report.visual.filter((v) => v.percent > 0), flows, catalogo: report.catalogo, console: report.console }, null, 1))
})().catch((e) => { console.error(e); process.exit(1) })
