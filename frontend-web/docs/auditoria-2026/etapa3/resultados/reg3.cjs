// Etapa 3 · regresión interactiva final. Uso: node reg3.cjs <origin> <etiqueta> <outDir> [--mutar]
// Comprueba: menú lateral (contraer/expandir/hover/foco), navegación por ancho y rol, cajón móvil,
// accesos rápidos, actualización de indicadores, odontograma 32 piezas, animaciones, permisos,
// desbordamiento horizontal, axe, errores JS y respuestas 5xx.
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')
const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')
const [origin, label, OUT, flag] = process.argv.slice(2)
const MUTAR = flag === '--mutar'
fs.mkdirSync(OUT, { recursive: true })
const API = 'http://127.0.0.1:8010/api'
const PASS = process.env.QA_PASSWORD
const H = { 375: 812, 768: 1024, 1024: 768, 1280: 800, 1440: 900, 1920: 1080 }
const R = { origin, label, fecha: new Date().toISOString(), checks: [], datos: {}, errors: [], http5xx: [] }
const ok = (grupo, nombre, cond, detalle) => { R.checks.push({ grupo, nombre, ok: Boolean(cond), detalle }); if (!cond) console.log('  ✗', grupo, '·', nombre, JSON.stringify(detalle)) }
const wait = (p, ms) => p.waitForTimeout(ms)
const settle = async (p) => { await p.waitForLoadState('networkidle').catch(() => {}); await wait(p, 700) }

const TOK = {}
async function apiToken(user) {
  if (TOK[user]) return TOK[user]
  const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ username: user, password: PASS }) }).then((x) => x.json())
  TOK[user] = r.access_token
  return r.access_token
}
async function api(method, url, body) {
  const t = await apiToken('doctora')
  return fetch(`${API}${url}`, { method, headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${t}` }, body: body ? JSON.stringify(body) : undefined }).then((x) => x.json())
}
const UI_LOGIN = new Set()
async function login(page, user) {
  if (UI_LOGIN.has(user)) {
    const t = await apiToken(user)
    await page.goto(`${origin}/acceso`); await page.evaluate((tk) => sessionStorage.setItem('clinic.access_token', tk), t)
    await page.goto(`${origin}/`); await settle(page)
    if (new URL(page.url()).pathname.startsWith('/acceso')) throw new Error('sesión inyectada no aceptada')
    return
  }
  UI_LOGIN.add(user)
  await page.goto(`${origin}/acceso`); await page.fill('#username', user); await page.fill('#password', PASS)
  await page.click('button[type="submit"]'); await page.waitForURL((u) => !u.pathname.startsWith('/acceso'), { timeout: 20000 }); await settle(page)
}
async function newPage(browser, w, opts = {}) {
  const context = await browser.newContext({ viewport: { width: w, height: H[w] }, locale: 'es-EC', timezoneId: 'America/Guayaquil', ...opts })
  const page = await context.newPage()
  page.on('pageerror', (e) => R.errors.push(`${w} ${e.message}`))
  page.on('response', (r) => { if (r.status() >= 500) R.http5xx.push(`${r.status()} ${r.url()}`) })
  return { context, page }
}
const overflow = (p) => p.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: innerWidth, overflow: document.documentElement.scrollWidth > innerWidth }))
const asideWidth = (p) => p.evaluate(() => Math.round(document.querySelector('aside')?.getBoundingClientRect().width ?? -1))
async function axe(page) {
  await page.addScriptTag({ content: axeSource })
  return page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map((v) => `${v.id}:${v.nodes.length}`))
}
const navLinks = (scope) => scope.locator('nav[aria-label="Navegación principal"] a').evaluateAll((as) => as.map((a) => ({ href: new URL(a.href).pathname, name: (a.getAttribute('aria-label') || a.textContent).trim() })))

;(async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  const pid = (await api('GET', '/pacientes')).data?.data?.find?.((p) => p.codigo_paciente === '002')?.id ?? (await api('GET', '/pacientes')).data.find((p) => p.codigo_paciente === '002').id

  // ── A. Menú lateral expandido / contraído (escritorio) ──
  for (const w of [1024, 1280, 1440, 1920]) {
    const { context, page } = await newPage(browser, w)
    await login(page, 'doctora')
    const g = `menu-lateral-${w}`
    const hamburger = await page.getByRole('button', { name: 'Abrir menú', exact: true }).isVisible().catch(() => false)
    ok(g, 'hamburguesa oculta en escritorio', !hamburger)
    const W0 = await asideWidth(page); R.datos[`anchoMenu${w}`] = W0
    ok(g, `expandido inicial ${W0} px (≥ 240)`, W0 >= 240, W0)
    const td = await page.evaluate(() => { const s = getComputedStyle(document.querySelector('aside')); return `${s.transitionProperty} ${s.transitionDuration}` })
    ok(g, 'transición de ancho 0,2 s', /width/.test(td) && /0\.2s/.test(td), td)
    const toggle = page.getByRole('button', { name: 'Contraer menú lateral' })
    ok(g, 'botón contraer con aria-expanded=true', (await toggle.getAttribute('aria-expanded')) === 'true')
    await toggle.click(); await page.mouse.move(w - 5, H[w] - 5); await wait(page, 450)
    ok(g, 'contraído 72 px', (await asideWidth(page)) === 72, await asideWidth(page))
    const exp = page.getByRole('button', { name: 'Expandir menú lateral' })
    ok(g, 'botón expandir con aria-expanded=false', (await exp.getAttribute('aria-expanded')) === 'false')
    const linksC = await navLinks(page)
    ok(g, 'enlaces con nombre accesible en contraído', linksC.length === 10 && linksC.every((l) => l.name.length > 2), linksC.map((l) => l.name))
    ok(g, 'sin desbordamiento contraído', !(await overflow(page)).overflow)
    await page.screenshot({ path: path.join(OUT, `doctora-${w}-contraido.png`) })
    // hover expande y al salir vuelve a contraer
    await page.mouse.move(30, 300); await wait(page, 450)
    ok(g, 'hover expande al ancho completo', (await asideWidth(page)) === W0, await asideWidth(page))
    if (w === 1440) await page.screenshot({ path: path.join(OUT, `doctora-${w}-contraido-hover.png`) })
    await page.mouse.move(w - 5, H[w] - 5); await wait(page, 450)
    ok(g, 'al salir el puntero vuelve a 72 px', (await asideWidth(page)) === 72, await asideWidth(page))
    // navegar desde el menú contraído conserva el estado
    const cajaBox = await page.locator('aside a[href="/caja"]').boundingBox()
    await page.mouse.move(cajaBox.x + 20, cajaBox.y + cajaBox.height / 2); await wait(page, 450)
    await page.locator('aside a[href="/caja"]').click(); await settle(page)
    await page.evaluate(() => document.activeElement?.blur()); await page.mouse.move(w - 5, H[w] - 5); await wait(page, 450)
    ok(g, 'navegación desde contraído → /caja', new URL(page.url()).pathname === '/caja', new URL(page.url()).pathname)
    ok(g, 'sigue contraído tras navegar', (await asideWidth(page)) === 72, await asideWidth(page))
    ok(g, 'enlace activo aria-current', (await page.locator('aside a[aria-current="page"]').getAttribute('href')) === '/caja')
    // foco por teclado expande
    await page.locator('aside a[href="/agenda"]').focus(); await wait(page, 450)
    ok(g, 'foco por teclado expande', (await asideWidth(page)) === W0, await asideWidth(page))
    await page.locator('main').first().click({ position: { x: 5, y: 5 }, force: true }).catch(() => {})
    await page.evaluate(() => document.activeElement?.blur()); await page.mouse.move(w - 5, H[w] - 5); await wait(page, 450)
    await page.getByRole('button', { name: 'Expandir menú lateral' }).click(); await page.mouse.move(w - 5, H[w] - 5); await wait(page, 450)
    ok(g, 'expandir vuelve al ancho completo', (await asideWidth(page)) === W0, await asideWidth(page))
    await context.close()
  }

  // ── B. Navegación por rol y ancho + desbordamiento + axe ──
  const expected = {
    doctora: ['/', '/agenda', '/citas-medicas', '/pacientes', '/actividades', '/caja', '/servicios', '/reportes', '/usuarios', '/configuracion'],
    asistente: ['/', '/pacientes', '/actividades'],
  }
  R.datos.axe = {}
  for (const role of ['doctora', 'asistente']) {
    for (const w of [375, 768, 1024, 1280, 1440, 1920]) {
      const { context, page } = await newPage(browser, w)
      await login(page, role)
      const g = `navegacion-${role}-${w}`
      const mobile = w < 1024
      let links
      if (mobile) {
        await page.getByRole('button', { name: 'Abrir menú', exact: true }).click(); await wait(page, 350)
        links = await navLinks(page.getByRole('dialog', { name: 'Menú de navegación' }))
        await page.keyboard.press('Escape'); await wait(page, 250)
        ok(g, 'Escape cierra el cajón', !(await page.getByRole('dialog', { name: 'Menú de navegación' }).isVisible().catch(() => false)))
        ok(g, 'foco vuelve al botón Abrir menú', await page.evaluate(() => document.activeElement?.getAttribute('aria-label') === 'Abrir menú'))
      } else links = await navLinks(page.locator('aside'))
      ok(g, 'módulos visibles = permitidos', JSON.stringify([...links.map((l) => l.href)].sort()) === JSON.stringify([...expected[role]].sort()), links.map((l) => l.href))
      for (const { href } of links) {
        if (mobile) {
          await page.getByRole('button', { name: 'Abrir menú', exact: true }).click(); await wait(page, 300)
          await page.getByRole('dialog', { name: 'Menú de navegación' }).locator(`a[href="${href}"]`).click()
        } else await page.locator(`aside a[href="${href}"]`).click()
        await settle(page)
        const pathname = new URL(page.url()).pathname
        const info = await page.evaluate(() => ({ h1: document.querySelector('h1')?.textContent?.trim().slice(0, 40), active: document.querySelector('a[aria-current="page"]')?.getAttribute('href'), title: document.querySelector('header')?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 60) }))
        const of = await overflow(page)
        ok(g, `${href}: ruta`, pathname === href, pathname)
        ok(g, `${href}: h1 y enlace activo`, Boolean(info.h1) && info.active === href, info)
        if (mobile) ok(g, `${href}: el cajón se cierra al navegar`, !(await page.getByRole('dialog', { name: 'Menú de navegación' }).isVisible().catch(() => false)))
        ok(g, `${href}: sin desbordamiento horizontal`, !of.overflow, of)
        if ([375, 768, 1440].includes(w)) { const v = await axe(page); R.datos.axe[`${role}-${w}-${href}`] = v; ok(g, `${href}: axe 0`, v.length === 0, v) }
      }
      await context.close()
    }
  }

  // ── C. Permisos: acceso directo por URL ──
  R.datos.permisos = {}
  for (const role of ['doctora', 'asistente']) {
    const { context, page } = await newPage(browser, 1440)
    await login(page, role)
    for (const href of [...expected.doctora, `/pacientes/${pid}/historial`, `/pacientes/${pid}/diagnosticos`]) {
      await page.goto(`${origin}${href}`); await settle(page)
      const final = new URL(page.url()).pathname
      const denied = await page.getByText('No tienes permiso para acceder a esta sección.').isVisible().catch(() => false)
      const navOk = (await page.locator(`aside a[href="${href}"]`).count()) > 0 || href.startsWith('/pacientes/')
      const allowed = final === href && !denied
      R.datos.permisos[`${role} ${href.replace(String(pid), 'P')}`] = denied ? `${final.replace(String(pid), 'P')} → «No tienes permiso…»` : final.replace(String(pid), 'P')
      if (!allowed) ok(`permisos-${role}`, `${href}: el módulo no aparece en el menú`, !navOk)
      const shouldAllow = role === 'doctora' || expected.asistente.includes(href) || href.startsWith('/pacientes/')
      ok(`permisos-${role}`, `${href.replace(String(pid), 'P')} ${shouldAllow ? 'permitido' : 'bloqueado'}`, allowed === shouldAllow, final)
    }
    await context.close()
  }

  // ── D. Accesos rápidos ──
  R.datos.accesos = {}
  for (const role of ['doctora', 'asistente']) {
    const { context, page } = await newPage(browser, 1440)
    await login(page, role)
    const quick = await page.locator('.dashboard-quick-link').evaluateAll((as) => as.map((a) => ({ href: new URL(a.href).pathname, text: a.textContent.trim() })))
    R.datos.accesos[role] = quick
    for (const q of quick) {
      await page.goto(`${origin}/`); await settle(page)
      await page.locator('.dashboard-quick-link', { hasText: q.text }).click(); await settle(page)
      const pathname = new URL(page.url()).pathname
      const opened = await page.evaluate(() => [...document.querySelectorAll('[role="dialog"], form[aria-label]')].filter((e) => e.getClientRects().length).map((e) => e.getAttribute('aria-label') || e.querySelector('h2')?.textContent?.trim() || e.getAttribute('aria-labelledby')))
      ok(`accesos-${role}`, `${q.text} → ${q.href}`, pathname === q.href, pathname)
      ok(`accesos-${role}`, `${q.text} abre su formulario`, opened.length > 0, opened)
      R.datos.accesos[`${role}:${q.text}`] = { pathname, opened }
    }
    await context.close()
  }

  // ── E. Odontograma: 32 piezas en todos los anchos ──
  R.datos.odontograma = {}
  for (const w of [375, 768, 1024, 1280, 1440, 1920]) {
    const { context, page } = await newPage(browser, w)
    await login(page, 'doctora')
    await page.goto(`${origin}/pacientes/${pid}/diagnosticos?apartado=odontograma`); await settle(page)
    const info = await page.evaluate(() => {
      const t = [...document.querySelectorAll('button[aria-label^="Pieza "]')]
      const vis = t.filter((b) => { const r = b.getBoundingClientRect(); return r.width > 8 && r.height > 8 && r.left >= 0 && r.right <= innerWidth + 0.5 })
      const nums = t.map((b) => b.getAttribute('aria-label').replace('Pieza ', ''))
      return { total: t.length, visibles: vis.length, unicas: new Set(nums).size, cuadrantes: document.querySelectorAll('.odontogram-quadrant').length, ancho: Math.round(t[0]?.getBoundingClientRect().width ?? 0), fuente: t[0] ? getComputedStyle(t[0]).fontSize : null }
    })
    const g = `odontograma-${w}`
    ok(g, '32 piezas únicas', info.total === 32 && info.unicas === 32, info)
    ok(g, '32 piezas visibles dentro del ancho', info.visibles === 32, info)
    ok(g, '4 cuadrantes', info.cuadrantes === 4, info)
    await page.getByRole('button', { name: 'Pieza 11', exact: true }).click(); await wait(page, 250)
    ok(g, 'seleccionar pieza 11', (await page.getByRole('button', { name: 'Pieza 11', exact: true }).getAttribute('aria-pressed')) === 'true')
    ok(g, 'sin desbordamiento', !(await overflow(page)).overflow, await overflow(page))
    R.datos.odontograma[w] = info
    await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}' })
    const chart = page.locator('.odontogram-chart').first()
    await chart.screenshot({ path: path.join(OUT, `odontograma-${w}.png`) })
    await context.close()
  }

  // ── F. Animaciones y transiciones ──
  {
    const { context, page } = await newPage(browser, 1440)
    await login(page, 'doctora')
    const anim = async (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const c = getComputedStyle(e); return `${c.animationName} ${c.animationDuration}` }, sel)
    const a = {}
    a.reveal = await anim('.admin-reveal')
    a.agenda = await anim('.dashboard-agenda-list ul') ?? await anim('.dashboard-agenda > .dashboard-panel-message')
    a.feed = await anim('.dashboard-feed')
    await page.getByRole('button', { name: /abrir menú de perfil/i }).click(); await wait(page, 50)
    a.menuPerfil = await anim('.admin-profile-menu')
    a.chevronPerfil = await page.evaluate(() => { const e = document.querySelector('.admin-profile-trigger svg:last-of-type'); return e ? getComputedStyle(e).transitionDuration : null })
    await page.keyboard.press('Escape')
    a.navActivo = await page.evaluate(() => { const e = document.querySelector('.admin-nav-link[aria-current="page"]'); if (!e) return null; const c = getComputedStyle(e, '::before'); return `${c.animationName} ${c.animationDuration}` })
    a.navHover = await page.evaluate(() => { const e = document.querySelector('.admin-nav-link'); if (!e) return null; const c = getComputedStyle(e); return `${c.transitionProperty.slice(0, 60)} ${c.transitionDuration}` })
    await page.goto(`${origin}/pacientes`); await settle(page)
    await page.getByRole('button', { name: /registrar paciente/i }).first().click(); await wait(page, 50)
    a.dialogo = await anim('.admin-dialog-panel') ?? await anim('[role="dialog"]')
    a.fondoDialogo = await anim('.admin-dialog-backdrop')
    await context.close()
    const m = await newPage(browser, 375)
    await login(m.page, 'doctora')
    await m.page.getByRole('button', { name: 'Abrir menú', exact: true }).click(); await wait(m.page, 50)
    a.cajon = await m.page.evaluate(() => { const e = document.querySelector('.admin-drawer-panel'); return e ? `${getComputedStyle(e).animationName} ${getComputedStyle(e).animationDuration}` : null })
    a.fondoCajon = await m.page.evaluate(() => { const e = document.querySelector('.admin-drawer-backdrop'); return e ? `${getComputedStyle(e).animationName} ${getComputedStyle(e).animationDuration}` : null })
    await m.context.close()
    const rm = await newPage(browser, 1440, { reducedMotion: 'reduce' })
    await login(rm.page, 'doctora')
    a.reducido = await rm.page.evaluate(() => ['.admin-reveal', '.dashboard-feed', '.dashboard-agenda-list ul'].map((s) => document.querySelector(s)).filter(Boolean).map((e) => getComputedStyle(e).animationName))
    await rm.context.close()
    R.datos.animaciones = a
    const has = (v) => typeof v === 'string' && !v.startsWith('none') && !/ 0s$/.test(v)
    for (const k of ['reveal', 'menuPerfil', 'dialogo', 'cajon', 'fondoCajon', 'fondoDialogo']) ok('animaciones', `${k} conserva animación`, has(a[k]), a[k])
    ok('animaciones', 'prefers-reduced-motion desactiva animaciones', a.reducido.every((n) => n === 'none'), a.reducido)
  }

  // ── G. Actualización de indicadores (solo --mutar) ──
  if (MUTAR) {
    const { context, page } = await newPage(browser, 1440)
    await login(page, 'doctora')
    const num = async (name) => { await page.waitForSelector(`section.dashboard-metric[aria-label="${name}"]`); await wait(page, 300); const t = await page.locator(`section.dashboard-metric[aria-label="${name}"]`).innerText(); const m = t.replace(name, '').match(/\d+/); return m ? Number(m[0]) : null }
    const before = { pacientes: await num('Pacientes registrados'), citas: await num('Citas programadas'), actividades: await num('Actividades') }
    // 1) Paciente creado desde el acceso rápido (flujo de UI) → indicador al volver al Dashboard
    await page.locator('.dashboard-quick-link', { hasText: 'Registrar paciente' }).click(); await settle(page)
    const sfx = String(Date.now()).slice(-6)
    await page.getByLabel('Nombres').fill(`Paciente Regresión ${label} ${sfx}`)
    await page.getByLabel('Cédula').fill(`09${sfx}11`)
    await page.locator('form[aria-label="Datos del nuevo paciente"] button[type="submit"]').click(); await settle(page); await wait(page, 800)
    await page.locator('aside a[href="/"]').click(); await settle(page)
    const afterUi = await num('Pacientes registrados')
    ok('indicadores', 'Pacientes registrados +1 tras alta por acceso rápido', afterUi === before.pacientes + 1, { antes: before.pacientes, despues: afterUi })
    // 2) Cita creada por otra vía (API) → se refleja al volver al Dashboard cuando la caché caduca (20 s)
    const d = new Date(); const D = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const hh = process.env.HORA || (label === 'antes' ? '23:00' : '23:30')
    await api('POST', '/agenda/cita-medica', { nombre_reserva: `Reserva Regresión ${label}`, fecha: D, hora_inicio: hh, hora_fin: hh.replace(':00', ':20').replace(':30', ':50'), descripcion: 'Control ficticio de regresión' })
    await api('POST', '/actividades', { codigo_paciente: '001', fecha: D, descripcion: `Actividad ficticia ${label}`, monto: 5 }).catch(() => null)
    await page.locator('aside a[href="/pacientes"]').click(); await settle(page); await wait(page, 21000)
    await page.locator('aside a[href="/"]').click(); await settle(page); await wait(page, 600)
    const afterApi = { citas: await num('Citas programadas'), actividades: await num('Actividades') }
    ok('indicadores', 'Citas programadas +1 tras crear cita y volver', afterApi.citas === before.citas + 1, { antes: before.citas, despues: afterApi.citas })
    const agendaRow = await page.locator('section[aria-labelledby="dashboard-agenda-title"]').innerText()
    ok('indicadores', 'la nueva cita aparece en Agenda de hoy', agendaRow.includes(`Reserva Regresión ${label}`))
    R.datos.indicadores = { before, afterUi, afterApi, actividadNota: 'la actividad por API es informativa' }
    await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important}' })
    await page.screenshot({ path: path.join(OUT, 'doctora-1440-dashboard-actualizado.png'), fullPage: true })
    await context.close()
  }

  await browser.close()
  const fail = R.checks.filter((c) => !c.ok)
  R.resumen = { total: R.checks.length, ok: R.checks.length - fail.length, fallos: fail.length, errores: R.errors.length, http5xx: R.http5xx.length }
  fs.writeFileSync(path.join(OUT, `regresion-${label}.json`), JSON.stringify(R, null, 1))
  console.log(JSON.stringify({ resumen: R.resumen, errores: R.errors.slice(0, 5), http5xx: R.http5xx.slice(0, 5), indicadores: R.datos.indicadores, accesos: R.datos.accesos, animaciones: R.datos.animaciones }, null, 1))
})().catch((e) => { console.error(e); process.exit(1) })
