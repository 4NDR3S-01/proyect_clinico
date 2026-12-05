// Etapa 4.1 (complemento): otro mes, eliminación, errores del servidor, carga, scroll y Dashboard. Uso: node flows41b.cjs <origin> <outDir>
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')
const [origin, OUT] = process.argv.slice(2)
fs.mkdirSync(OUT, { recursive: true })
const API = 'http://127.0.0.1:8010/api'
const res = { origin, fecha: new Date().toISOString(), checks: [], errors: [], http5xx: [], api: [] }
const check = (name, ok, detail = '') => { res.checks.push({ name, ok: Boolean(ok), detail: String(detail) }); console.log(ok ? '✅' : '❌', name, detail) }
const pad = (n) => String(n).padStart(2, '0')
const now = new Date()
const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
const next = new Date(now.getFullYear(), now.getMonth() + 1, 2)
const nextKey = `${next.getFullYear()}-${pad(next.getMonth() + 1)}-02`
const next3 = `${next.getFullYear()}-${pad(next.getMonth() + 1)}-03`
async function login(user) { return (await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ username: user, password: process.env.QA_PASSWORD }) }).then((r) => r.json())).access_token }
async function ctx(browser, tk, viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport, locale: 'es-EC', timezoneId: 'America/Guayaquil' })
  await context.addInitScript((t) => { if (!sessionStorage.getItem('clinic.access_token')) sessionStorage.setItem('clinic.access_token', t) }, tk)
  const page = await context.newPage()
  page.on('pageerror', (e) => res.errors.push(e.message))
  page.on('response', (r) => { if (r.status() >= 500 && !r.headers()['x-simulated']) res.http5xx.push(`${r.status()} ${r.url()}`); if (/\/api\/agenda/.test(r.url()) && r.request().method() !== 'GET') res.api.push(`${r.request().method()} ${r.url().replace(API, '')} → ${r.status()}`) })
  return { context, page }
}
const settle = async (page, ms = 600) => { await page.waitForLoadState('networkidle').catch(() => {}); await page.waitForTimeout(ms) }
const nav = async (page, name) => { await page.getByRole('navigation').getByRole('link', { name, exact: true }).click(); await settle(page) }
const shot = (page, name) => page.screenshot({ path: path.join(OUT, `${name}.png`) })
async function metric(page) { const card = page.getByRole('region', { name: 'Citas programadas' }); await card.waitFor(); await page.waitForTimeout(500); return Number((await card.innerText()).split('\n').map((l) => l.trim()).find((l) => /^\d+$/.test(l))) }

;(async () => {
  const tk = await login('doctora')
  const browser = await chromium.launch({ channel: 'chrome' })
  const { context, page } = await ctx(browser, tk)

  // A. Scroll vertical independiente del registro mensual y sin scroll horizontal
  for (const w of [1280, 1440, 1920]) {
    await page.setViewportSize({ width: w, height: w === 1920 ? 1080 : w === 1440 ? 900 : 800 })
    await page.goto(`${origin}/agenda`); await settle(page)
    const m = await page.getByRole('region', { name: 'Lista de registros del mes' }).evaluate(async (el) => {
      const before = window.scrollY; el.scrollTop = 400; await new Promise((r) => setTimeout(r, 100))
      return { overflowY: getComputedStyle(el).overflowY, scrollable: el.scrollHeight > el.clientHeight, inner: el.scrollTop, page: window.scrollY - before, hScroll: document.documentElement.scrollWidth > innerWidth }
    })
    check(`Agenda ${w}px: registro mensual con scroll vertical propio y sin scroll horizontal`, m.overflowY === 'auto' && m.scrollable && m.inner > 0 && m.page === 0 && !m.hScroll, JSON.stringify(m))
  }
  await page.setViewportSize({ width: 1440, height: 900 })

  // B. Dashboard inicial
  await page.goto(`${origin}/`); await settle(page)
  const v0 = await metric(page)

  // C. Programar hoy y reprogramar hacia el mes siguiente desde la Agenda
  await nav(page, 'Agenda')
  await page.getByRole('button', { name: 'Programar cita' }).click()
  let form = page.getByRole('form', { name: 'Agendar cita médica' }); await form.waitFor()
  await form.getByRole('combobox', { name: 'Buscar paciente' }).fill('Sofía')
  await form.getByRole('option', { name: /Sofía Simulada Paredes/ }).click()
  await form.getByLabel('Hora de inicio').fill('22:00'); await form.getByLabel('Hora de fin').fill('22:20')
  await form.getByLabel('Descripción (opcional)').fill('Cita E2E otro mes')
  await form.getByRole('button', { name: 'Guardar cita' }).click()
  await page.getByText('Cita médica registrada correctamente.').waitFor({ timeout: 15000 }); await settle(page)
  await nav(page, 'Dashboard')
  const v1 = await metric(page)
  check('Dashboard: +1 al programar hoy', v1 === v0 + 1, `${v0} → ${v1}`)
  await nav(page, 'Agenda')
  await page.getByRole('button', { name: 'Más opciones para Cita E2E otro mes' }).click()
  await page.getByRole('button', { name: 'Editar', exact: true }).click()
  form = page.getByRole('form', { name: 'Editar registro de agenda' }); await form.waitFor()
  await form.getByLabel('Fecha').fill(nextKey)
  await page.waitForTimeout(150)
  const notLoaded = await form.getByText('Los horarios de ese mes aún no están cargados.').count()
  const falseFree = await form.getByText(/todo el horario está libre/).count()
  check('Otro mes: indica que los horarios no están cargados y no afirma que el día está libre', notLoaded && !falseFree)
  await shot(page, 'b01-agenda-otro-mes-sin-cargar')
  await form.getByRole('button', { name: 'Consultar horarios de este día' }).click()
  const busy = form.getByRole('list', { name: 'Horarios ocupados este día' }); await busy.waitFor({ timeout: 10000 })
  check('Otro mes: la consulta bajo demanda muestra los horarios reales del día', /09:00–09:30\s*·\s*Cita médica/.test(await busy.innerText()), (await busy.innerText()).replace(/\s+/g, ' '))
  await form.getByLabel('Hora de inicio').fill('09:10'); await form.getByLabel('Hora de fin').fill('09:40')
  check('Otro mes: aviso de cruce con 09:00–09:30', await form.getByText(/Se cruza con un registro de 09:00–09:30/).count())
  await shot(page, 'b02-agenda-otro-mes-cruce')
  await form.getByRole('button', { name: 'Guardar cambios' }).click()
  const alert = form.getByRole('alert'); await alert.waitFor({ timeout: 15000 })
  check('Otro mes: el backend rechaza el cruce y el diálogo conserva el mensaje', /ocupado/i.test(await alert.innerText()), await alert.innerText())
  await form.getByLabel('Hora de inicio').fill('10:00'); await form.getByLabel('Hora de fin').fill('10:30')
  await form.getByRole('button', { name: 'Guardar cambios' }).click()
  await form.waitFor({ state: 'detached', timeout: 15000 }); await settle(page)
  check('Otro mes: la cita deja de aparecer en el mes actual', !(await page.getByRole('region', { name: 'Registros agendados' }).getByText('Cita E2E otro mes').count()))
  await page.getByRole('button', { name: 'Mes siguiente' }).click(); await settle(page)
  const moved = page.getByRole('region', { name: 'Registros agendados' }).locator('li', { hasText: 'Cita E2E otro mes' })
  check('Otro mes: aparece el día 2 del mes siguiente a las 10:00', /10:00/.test(await moved.locator('time').innerText().catch(() => '')))
  await shot(page, 'b03-agenda-mes-siguiente')
  await nav(page, 'Dashboard')
  const v2 = await metric(page)
  check('Dashboard: −1 al mover la cita de hoy a otro mes', v2 === v0, `${v1} → ${v2}`)

  // D. Eliminar desde la Agenda
  await nav(page, 'Agenda')
  if (!(await page.getByRole('button', { name: 'Más opciones para Cita E2E otro mes' }).count())) { await page.getByRole('button', { name: 'Mes siguiente' }).click(); await settle(page) }
  await page.getByRole('button', { name: 'Más opciones para Cita E2E otro mes' }).click()
  await page.getByRole('button', { name: 'Eliminar', exact: true }).click()
  form = page.getByRole('form', { name: 'Eliminar registro de agenda' }); await form.waitFor()
  await shot(page, 'b04-agenda-eliminar')
  await form.getByRole('button', { name: 'Eliminar' }).click()
  await form.waitFor({ state: 'detached', timeout: 15000 }); await settle(page)
  check('Eliminar (Agenda): el registro desaparece', !(await page.getByText('Cita E2E otro mes').count()))

  // E. Citas médicas: reprogramar a otro mes y eliminar
  const created = await fetch(`${API}/agenda/cita-medica`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${tk}` }, body: JSON.stringify({ codigo_paciente: '004', fecha: today, hora_inicio: '21:00', hora_fin: '21:30', descripcion: 'Cita E2E citas' }) }).then((r) => r.status)
  check('Datos: cita ficticia creada por la API existente', created === 201, created)
  await page.goto(`${origin}/citas-medicas`); await settle(page)
  await page.getByLabel('Mes').fill(today.slice(0, 7)); await settle(page)
  const card = page.locator('[data-appointment-id]', { hasText: 'Cita E2E citas' })
  await card.getByRole('button', { name: 'Ver detalles' }).click()
  const panel = page.getByRole('region', { name: 'Detalles de la cita' }); await panel.waitFor()
  await panel.getByRole('button', { name: 'Reprogramar cita' }).click()
  let dialog = page.getByRole('dialog', { name: 'Editar cita médica' }); await dialog.waitFor()
  await dialog.getByLabel('Fecha de la cita *').fill(next3)
  check('Citas · otro mes: no afirma disponibilidad sin datos', await dialog.getByText('Los horarios de ese mes aún no están cargados.').count() && !(await dialog.getByText(/todo el horario está libre/).count()))
  await dialog.getByRole('button', { name: 'Consultar horarios de este día' }).click()
  await dialog.getByText(/Sin registros para este día|Horarios ocupados este día/).first().waitFor()
  await page.waitForTimeout(400)
  check('Citas · otro mes: muestra el resultado real de la consulta', await dialog.getByText('Sin registros para este día: todo el horario está libre.').count() || await dialog.getByRole('list', { name: 'Horarios ocupados este día' }).count())
  await shot(page, 'b05-citas-reprogramar-otro-mes')
  await dialog.getByRole('button', { name: 'Guardar cambios' }).click()
  await dialog.waitFor({ state: 'detached', timeout: 15000 }); await settle(page)
  check('Citas · otro mes: deja de aparecer en el mes actual', !(await page.locator('[data-appointment-id]', { hasText: 'Cita E2E citas' }).count()))
  await page.getByLabel('Mes').fill(next3.slice(0, 7)); await settle(page)
  const nextCard = page.locator('[data-appointment-id]', { hasText: 'Cita E2E citas' })
  check('Citas · otro mes: aparece en el mes siguiente', await nextCard.count(), await nextCard.innerText().then((t) => t.replace(/\s+/g, ' ')).catch(() => ''))
  await nextCard.getByRole('button', { name: /^Opciones de cita para/ }).click()
  await page.getByRole('button', { name: 'Eliminar', exact: true }).click()
  dialog = page.getByRole('dialog', { name: 'Eliminar registro' }); await dialog.waitFor()
  await shot(page, 'b06-citas-eliminar')
  await dialog.getByRole('button', { name: 'Confirmar' }).click()
  await dialog.waitFor({ state: 'detached', timeout: 15000 }); await settle(page)
  check('Eliminar (Citas): la cita desaparece del listado', !(await page.locator('[data-appointment-id]', { hasText: 'Cita E2E citas' }).count()))

  // F. Error del servidor en una escritura (cancelar → 500 simulado en el navegador)
  await page.getByLabel('Mes').fill(today.slice(0, 7)); await settle(page)
  await page.locator('[data-appointment-id]', { hasText: 'Programada' }).first().getByRole('button', { name: 'Ver detalles' }).click()
  await page.route('**/api/agenda/*/cancelar', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Error simulado"}', headers: { 'x-simulated': '1' } }))
  await page.getByRole('region', { name: 'Detalles de la cita' }).getByRole('button', { name: 'Cancelar cita' }).click()
  dialog = page.getByRole('dialog', { name: 'Cancelar cita médica' }); await dialog.waitFor()
  await dialog.getByRole('button', { name: 'Confirmar' }).click()
  const err = dialog.getByRole('alert'); await err.waitFor({ timeout: 10000 })
  check('Error 500 al cancelar: mensaje genérico, el diálogo sigue abierto y el estado no cambia', /No fue posible completar la operación/.test(await err.innerText()) && await page.getByRole('region', { name: 'Detalles de la cita' }).getByText('Programada', { exact: true }).count(), await err.innerText())
  await shot(page, 'b07-citas-error-500-cancelar')
  await page.unroute('**/api/agenda/*/cancelar')
  await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click()
  await context.close()

  // G. Estados de carga y error de lectura con reintento (Agenda y Citas)
  for (const [view, label, list] of [['/agenda', 'Cargando agenda…', 'Lista de registros del mes'], ['/citas-medicas', 'Cargando citas médicas…', 'Gestión de citas médicas']]) {
    const c = await ctx(browser, tk)
    let mode = 'delay'
    await c.page.route(/\/api\/agenda\?(?!.*estado=)/, async (r) => {
      if (mode === 'delay') { await new Promise((x) => setTimeout(x, 1500)); mode = 'fail'; return r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Error simulado"}', headers: { 'x-simulated': '1' } }) }
      return r.continue()
    })
    await c.page.goto(`${origin}${view}`)
    const loading = await c.page.getByRole('status').filter({ hasText: label }).waitFor({ timeout: 8000 }).then(() => true, () => false)
    check(`${view}: estado de carga con skeleton accesible`, loading)
    await c.page.screenshot({ path: path.join(OUT, `b08-cargando${view.replace('/', '-')}.png`) })
    const retry = c.page.getByRole('button', { name: 'Reintentar' }).first()
    const failed = await retry.waitFor({ timeout: 8000 }).then(() => true, () => false)
    check(`${view}: error 500 en la lectura muestra el estado de error con «Reintentar»`, failed)
    await c.page.screenshot({ path: path.join(OUT, `b08-error-lectura${view.replace('/', '-')}.png`) })
    mode = 'pass'
    await retry.click(); await settle(c.page)
    check(`${view}: «Reintentar» recupera los datos`, await c.page.getByRole('region', { name: list }).count() && !(await c.page.getByRole('button', { name: 'Reintentar' }).count()))
    await c.context.close()
  }

  // H. Tablet y móvil: sin scroll horizontal tras las interacciones principales
  for (const vp of [{ width: 768, height: 1024 }, { width: 375, height: 812 }]) {
    const c = await ctx(browser, tk, vp)
    await c.page.goto(`${origin}/citas-medicas`); await settle(c.page)
    await c.page.getByRole('button', { name: 'Ver detalles' }).first().click(); await c.page.waitForTimeout(400)
    const h1 = await c.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
    await c.page.keyboard.press('Escape'); await c.page.waitForTimeout(400)
    await c.page.goto(`${origin}/agenda`); await settle(c.page)
    await c.page.getByRole('button', { name: 'Programar cita' }).click(); await c.page.waitForTimeout(400)
    const h2 = await c.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
    check(`${vp.width}px: detalle de cita y diálogo de programación sin scroll horizontal`, h1 && h2)
    await c.context.close()
  }
  await browser.close()
  res.resumen = { ok: res.checks.filter((c) => c.ok).length, total: res.checks.length }
  fs.writeFileSync(path.join(OUT, 'flujos-complementarios.json'), JSON.stringify(res, null, 1))
  console.log('RESUMEN', res.resumen, 'errores', res.errors.length, '5xx reales', res.http5xx.length); console.log(res.api.join('\n'))
})().catch((e) => { console.error(e); res.fatal = String(e); fs.writeFileSync(path.join(OUT, 'flujos-complementarios.json'), JSON.stringify(res, null, 1)); process.exit(1) })
