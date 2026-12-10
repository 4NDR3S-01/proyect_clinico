// Etapa 3: capturas por rol y ancho + axe + comprobaciones de layout. Uso: node cap3.cjs <origin> <outDir>
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')
const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')
const [origin, OUT] = process.argv.slice(2)
fs.mkdirSync(OUT, { recursive: true })
const API = 'http://127.0.0.1:8010/api'
const WIDTHS = [375, 768, 1280, 1440, 1920]
const H = { 375: 812, 768: 1024, 1280: 800, 1440: 900, 1920: 1080 }
const report = { origin, fecha: new Date().toISOString(), axe: {}, layout: {}, errors: [], http5xx: [] }

async function patientId() {
  const login = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ username: 'doctora', password: process.env.QA_PASSWORD }) }).then((r) => r.json())
  const list = await fetch(`${API}/pacientes`, { headers: { Accept: 'application/json', Authorization: `Bearer ${login.access_token}` } }).then((r) => r.json())
  return (list.data?.data ?? list.data).find((p) => p.codigo_paciente === '002').id
}
const settle = async (page) => { await page.waitForLoadState('networkidle').catch(() => {}); await page.waitForTimeout(900) }
const freeze = (page) => page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}' })
async function login(page, user) {
  await page.goto(`${origin}/acceso`); await page.fill('#username', user); await page.fill('#password', process.env.QA_PASSWORD)
  await page.click('button[type="submit"]'); await page.waitForURL((u) => !u.pathname.startsWith('/acceso'), { timeout: 20000 }); await settle(page)
}
async function axe(page, key) {
  await page.addScriptTag({ content: axeSource })
  report.axe[key] = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map((v) => ({ id: v.id, nodes: v.nodes.length, target: v.nodes[0]?.target?.join(' ') })))
}
async function layout(page, key) {
  report.layout[key] = await page.evaluate(() => {
    const small = [...document.querySelectorAll('body *')].filter((e) => e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && e.getClientRects().length && parseFloat(getComputedStyle(e).fontSize) < 12).map((e) => `${e.tagName}.${String(e.className).split(' ')[0]}:${getComputedStyle(e).fontSize}`)
    const btn = document.querySelector('main button, main a.admin-primary')
    return { overflow: document.documentElement.scrollWidth > innerWidth, textoMenor12px: [...new Set(small)].slice(0, 12), totalMenor12px: small.length, h1: [...document.querySelectorAll('h1')].map((h) => `${h.textContent.trim().slice(0, 40)} ${getComputedStyle(h).fontSize}/${getComputedStyle(h).fontWeight}`), boton: btn ? `${getComputedStyle(btn).fontSize}/${getComputedStyle(btn).fontWeight}` : null }
  })
}

;(async () => {
  const pid = await patientId()
  const browser = await chromium.launch({ channel: 'chrome' })
  const doctorViews = ['/', '/agenda', '/citas-medicas', '/actividades', '/caja', '/pacientes', '/servicios', '/usuarios', '/configuracion', '/reportes', `/pacientes/${pid}/historial`, `/pacientes/${pid}/diagnosticos?apartado=odontograma`, `/pacientes/${pid}/radiografias`]
  const roles = { doctora: { views: doctorViews, wide: ['/', '/pacientes', '/agenda'] }, asistente: { views: ['/', '/actividades', '/pacientes'], wide: ['/'] } }
  const slug = (v) => (v === '/' ? 'dashboard' : v.replace(/^\//, '').replace(pid, 'P').replace(/[/?=]/g, '-'))
  for (const [role, { views, wide }] of Object.entries(roles)) {
    for (const w of WIDTHS) {
      const context = await browser.newContext({ viewport: { width: w, height: H[w] }, locale: 'es-EC', timezoneId: 'America/Guayaquil' })
      const page = await context.newPage()
      page.on('pageerror', (e) => report.errors.push(`${role} ${w} ${e.message}`))
      page.on('response', (r) => { if (r.status() >= 500) report.http5xx.push(`${r.status()} ${r.url()}`) })
      await login(page, role)
      const list = w === 1440 ? views : wide
      for (const view of list) {
        await page.goto(`${origin}${view}`); await settle(page); await freeze(page)
        const key = `${role}-${w}-${slug(view)}`
        await page.screenshot({ path: path.join(OUT, `${key}.png`), fullPage: true })
        await layout(page, key)
        if (w === 1440 || view === '/') await axe(page, key)
      }
      // Estados de navegación
      await page.goto(`${origin}/`); await settle(page); await freeze(page)
      if (w < 1024) {
        await page.getByRole('button', { name: 'Abrir menú', exact: true }).click(); await page.waitForTimeout(400)
        await page.screenshot({ path: path.join(OUT, `${role}-${w}-menu-movil.png`) })
        await axe(page, `${role}-${w}-menu-movil`)
        await page.keyboard.press('Escape'); await page.waitForTimeout(200)
      } else {
        const toggle = page.getByRole('button', { name: 'Contraer menú lateral' })
        if (await toggle.count()) { await toggle.click(); await page.mouse.move(w - 10, H[w] - 10); await page.waitForTimeout(400); await page.screenshot({ path: path.join(OUT, `${role}-${w}-menu-contraido.png`) }); await page.getByRole('button', { name: 'Expandir menú lateral' }).click(); await page.waitForTimeout(300) }
      }
      if (w === 1440 || w === 375) {
        await page.getByRole('button', { name: /abrir menú de perfil/i }).click(); await page.waitForTimeout(300)
        await page.screenshot({ path: path.join(OUT, `${role}-${w}-menu-perfil.png`) })
        await axe(page, `${role}-${w}-menu-perfil`)
        await page.keyboard.press('Escape')
      }
      await context.close()
    }
  }
  // Público
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  for (const v of ['/inicio', '/acceso']) { await page.goto(`${origin}${v}`); await settle(page); await freeze(page); await page.screenshot({ path: path.join(OUT, `publico-1440-${v.slice(1)}.png`), fullPage: true }); await axe(page, `publico-1440-${v.slice(1)}`) }
  await browser.close()
  fs.writeFileSync(path.join(OUT, 'reporte.json'), JSON.stringify(report, null, 1))
  const axeTotal = Object.entries(report.axe).filter(([, v]) => v.length)
  console.log(JSON.stringify({ axeConViolaciones: axeTotal, overflow: Object.entries(report.layout).filter(([, v]) => v.overflow).map(([k]) => k), errores: report.errors, http5xx: report.http5xx, muestra: report.layout['doctora-1440-dashboard'], pacientes: report.layout['doctora-1440-pacientes'] }, null, 1))
})().catch((e) => { console.error(e); process.exit(1) })
