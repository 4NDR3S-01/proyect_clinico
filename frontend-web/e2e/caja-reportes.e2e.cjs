// Etapa 4.5 · Caja y Reportes contra el backend AISLADO: totales del servidor, egresos reales (ficticios), CSV, impresión y permisos.
'use strict'
const fs = require('fs')
const { BASE, assertDisposableEnvironment, api, apiToken, authenticate, launch, outputPath, psql, settle, recorder, runAxe } = require('./lib.cjs')

const usd = (value) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(value))
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

async function main() {
  const { env } = await assertDisposableEnvironment()
  const rec = recorder(process.argv[2] ?? outputPath('caja-reportes.json'))
  const { check } = rec
  const token = await apiToken('doctora')
  const sfx = String(Date.now()).slice(-6)
  const concept = `Egreso E2E ficticio ${sfx}`
  const daySummary = async () => (await api('GET', `/reportes/caja?periodo=dia&fecha=${today()}`, null, token)).data
  const countConcept = () => Number(psql(env, `SELECT count(*) FROM egresos WHERE concepto = '${concept}'`))
  const before = await daySummary()
  const dashboardBefore = (await api('GET', '/reportes/dashboard', null, token)).data.mes_actual

  const browser = await launch()
  const errors = []
  const track = (page) => { page.on('pageerror', (e) => errors.push(e.message)); page.on('response', (r) => { if (r.status() >= 500) errors.push(`HTTP ${r.status()} ${r.url()}`) }); page.on('dialog', (d) => { errors.push(`diálogo nativo: ${d.message()}`); void d.dismiss() }) }
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
  await authenticate(context, 'doctora')
  const page = await context.newPage(); track(page)
  const kpi = (label) => page.getByRole('region', { name: 'Resumen de Caja' }).locator('.cash-kpi').filter({ has: page.getByText(label, { exact: true }) }).locator('.cash-kpi-value')

  // 1. Totales del día = API.
  await page.goto(`${BASE}/caja`); await page.getByRole('region', { name: 'Resumen de Caja' }).waitFor(); await settle(page)
  check('Caja: indicadores del día iguales a /reportes/caja', (await kpi('Ingresos').innerText()) === usd(before.ingresos) && (await kpi('Egresos').innerText()) === usd(before.egresos) && (await kpi('Saldo').innerText()) === usd(before.saldo), before)

  // 2. Registro con doble envío → un solo egreso; indicadores actualizados desde el servidor.
  const trigger = page.getByRole('button', { name: 'Registrar egreso' }).first()
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: 'Registrar egreso' })
  await dialog.getByLabel('Concepto').fill(concept)
  await dialog.getByLabel('Monto (USD)').fill('12.34')
  await dialog.getByRole('button', { name: 'Registrar egreso' }).dblclick()
  await dialog.waitFor({ state: 'hidden', timeout: 20000 })
  await page.getByRole('status').filter({ hasText: /registrad/i }).first().waitFor({ timeout: 15000 })
  const afterCreate = await daySummary()
  check('Caja: doble clic → un solo egreso en la base', countConcept() === 1, countConcept())
  check('Caja: egresos del servidor +12.34', Math.round((Number(afterCreate.egresos) - Number(before.egresos)) * 100) === 1234, afterCreate)
  check('Caja: indicadores actualizados con los totales del servidor', (await kpi('Egresos').innerText()) === usd(afterCreate.egresos) && (await kpi('Saldo').innerText()) === usd(afterCreate.saldo))
  check('Caja: foco devuelto a «Registrar egreso»', await trigger.evaluate((el) => el === document.activeElement))
  await page.getByRole('button', { name: 'Cerrar aviso' }).click()
  check('Caja: el aviso de éxito se cierra', (await page.getByRole('status').filter({ hasText: /registrad/i }).count()) === 0)

  // 3. Filtros de la vista y subtotal.
  await page.getByRole('group', { name: 'Tipo de movimiento' }).getByRole('button', { name: /Egresos/ }).click()
  await page.getByLabel('Buscar movimiento').fill(`ficticio ${sfx}`)
  const rows = page.getByRole('region', { name: 'Lista de movimientos' }).locator('.cash-movement-row')
  check('Caja: tipo + búsqueda → 1 movimiento', (await rows.count()) === 1 && /12\.34/.test(await rows.first().innerText()))
  check('Caja: subtotal de la vista separado de los totales', /Subtotal de la vista:.*−\$12\.34/.test(await page.locator('.cash-view-summary').innerText()) && (await kpi('Egresos').innerText()) === usd(afterCreate.egresos))

  // 4. CSV descargado = vista filtrada.
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar CSV' }).click()])
  const csvText = fs.readFileSync(await download.path(), 'utf8')
  check('Caja: CSV con BOM, cabecera y el egreso en negativo', download.suggestedFilename().endsWith('-filtrado.csv') && csvText.charCodeAt(0) === 0xfeff && csvText.includes('Fecha;Tipo;Concepto') && csvText.includes(`${concept};;;-12.34`), download.suggestedFilename())

  // 5. Edición → servidor y vista; persistencia tras recargar.
  await rows.first().getByRole('button', { name: `Opciones de egreso para ${concept}` }).click()
  await page.getByRole('menuitem', { name: 'Editar' }).click()
  const edit = page.getByRole('dialog', { name: 'Editar egreso' })
  await edit.getByLabel('Monto (USD)').fill('20')
  await edit.getByRole('button', { name: 'Guardar cambios' }).click()
  await edit.waitFor({ state: 'hidden', timeout: 20000 })
  const afterEdit = await daySummary()
  check('Caja: edición persistida (egresos +20.00 respecto al inicio)', Math.round((Number(afterEdit.egresos) - Number(before.egresos)) * 100) === 2000, afterEdit)
  await page.reload(); await page.getByRole('region', { name: 'Resumen de Caja' }).waitFor(); await settle(page)
  check('Caja: tras recargar, los indicadores coinciden con el servidor', (await kpi('Egresos').innerText()) === usd(afterEdit.egresos) && (await kpi('Saldo').innerText()) === usd(afterEdit.saldo))

  // 6. Dashboard: «Saldo del mes» refleja el egreso.
  const dashboardAfter = (await api('GET', '/reportes/dashboard', null, token)).data.mes_actual
  await page.goto(`${BASE}/`); await settle(page, 1200)
  check('Dashboard: «Saldo del mes» = servidor y bajó 20.00', Math.round((Number(dashboardBefore.saldo) - Number(dashboardAfter.saldo)) * 100) === 2000 && (await page.locator('main').innerText()).includes(usd(dashboardAfter.saldo)), { antes: dashboardBefore.saldo, despues: dashboardAfter.saldo })

  // 7. Eliminación: cancelar no borra; confirmar sí.
  await page.goto(`${BASE}/caja`); await page.getByRole('region', { name: 'Resumen de Caja' }).waitFor(); await settle(page)
  await page.getByLabel('Buscar movimiento').fill(sfx)
  const target = page.getByRole('button', { name: `Opciones de egreso para ${concept}` })
  await target.click(); await page.getByRole('menuitem', { name: 'Eliminar' }).click()
  const remove = page.getByRole('dialog', { name: 'Eliminar egreso' })
  check('Caja: la confirmación muestra el egreso', /20\.00/.test(await remove.innerText()) && (await remove.innerText()).includes(concept))
  await remove.getByRole('button', { name: 'Cancelar' }).click()
  check('Caja: cancelar no elimina', countConcept() === 1)
  await target.click(); await page.getByRole('menuitem', { name: 'Eliminar' }).click()
  await remove.getByRole('button', { name: 'Confirmar eliminación' }).click()
  await remove.waitFor({ state: 'hidden', timeout: 20000 }); await settle(page)
  const afterDelete = await daySummary()
  check('Caja: eliminación confirmada y totales de vuelta al inicio', countConcept() === 0 && afterDelete.egresos === before.egresos && (await kpi('Egresos').innerText()) === usd(before.egresos))

  // 8. Período mensual = API (incluye ingresos reales de actividades).
  const now = new Date()
  const monthApi = (await api('GET', `/reportes/caja?periodo=mes&mes=${now.getMonth() + 1}&anio=${now.getFullYear()}`, null, token)).data
  await page.getByRole('group', { name: 'Período' }).getByRole('button', { name: 'Mes' }).click(); await settle(page)
  check('Caja: mes actual = servidor (totales y nº de movimientos)', (await kpi('Ingresos').innerText()) === usd(monthApi.ingresos) && (await kpi('Saldo').innerText()) === usd(monthApi.saldo) && (await page.locator('.cash-movements').innerText()).includes(`${monthApi.movimientos.length} movimiento`))

  // CSV completo de un mes CON movimientos: el más reciente de los últimos 12 según la API (sin depender de la fecha de ejecución).
  let csvMonth = null
  for (let back = 0; back < 12 && !csvMonth; back += 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - back, 1)
    const data = (await api('GET', `/reportes/caja?periodo=mes&mes=${d.getMonth() + 1}&anio=${d.getFullYear()}`, null, token)).data
    if (data.movimientos.length) csvMonth = { value: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, data }
  }
  if (!csvMonth) throw new Error('Sin movimientos en los últimos 12 meses: ejecuta «npm run e2e:seed-clinico».')
  await page.getByLabel('Mes del reporte').fill(csvMonth.value); await page.getByRole('button', { name: 'Aplicar' }).click(); await settle(page, 800)
  await page.getByLabel('Buscar movimiento').fill('')
  await page.getByRole('group', { name: 'Tipo de movimiento' }).getByRole('button', { name: /Todos/ }).click()
  check(`Caja: ${csvMonth.value} = servidor (indicadores)`, (await kpi('Ingresos').innerText()) === usd(csvMonth.data.ingresos) && (await kpi('Egresos').innerText()) === usd(csvMonth.data.egresos) && (await kpi('Saldo').innerText()) === usd(csvMonth.data.saldo))
  const monthApiCsv = csvMonth.data
  const [monthCsv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar CSV' }).click()])
  const cashCsvRows = fs.readFileSync(await monthCsv.path(), 'utf8').replace(/^﻿/, '').split(/\r?\n/).slice(1).filter(Boolean)
  const csvNet = cashCsvRows.reduce((sum, line) => sum + Number(line.split(';').at(-1)), 0)
  check('Caja: CSV del mes completo = API (filas y saldo neto)', cashCsvRows.length === monthApiCsv.movimientos.length && Math.round(csvNet * 100) === Math.round(Number(monthApiCsv.saldo) * 100), { filas: cashCsvRows.length, api: monthApiCsv.movimientos.length, csvNet, saldo: monthApiCsv.saldo })

  // 9. Error de conexión y recuperación.
  await page.route('**/api/reportes/caja**', (route) => route.abort())
  await page.getByRole('group', { name: 'Período' }).getByRole('button', { name: 'Año' }).click(); await settle(page, 800)
  check('Caja: sin conexión muestra error con «Reintentar»', await page.getByRole('button', { name: 'Reintentar' }).first().isVisible())
  await page.unroute('**/api/reportes/caja**')
  await page.getByRole('button', { name: 'Reintentar' }).first().click()
  check('Caja: «Reintentar» recupera los indicadores', await page.getByRole('region', { name: 'Resumen de Caja' }).waitFor({ timeout: 10000 }).then(() => true, () => false))

  // 10. Reportes = API.
  const economic = (await api('GET', '/reportes/economicos', null, token)).data
  const financial = (await api('GET', `/reportes/financieros?anio=${now.getFullYear()}`, null, token)).data
  const clinical = (await api('GET', '/reportes/clinicos', null, token)).data
  await page.goto(`${BASE}/reportes`); await page.getByRole('region', { name: 'Reporte económico' }).locator('.report-stat').first().waitFor(); await settle(page)
  const econText = await page.getByRole('region', { name: 'Reporte económico' }).innerText()
  check('Reportes: económico global = API', [economic.ingresos, economic.egresos, economic.saldo].every((v) => econText.includes(usd(v))) && /Histórico global/i.test(econText))
  const financialRegion = page.getByRole('region', { name: 'Reporte financiero anual' })
  await financialRegion.scrollIntoViewIfNeeded(); await financialRegion.locator('tbody tr').first().waitFor()
  const monthRows = await financialRegion.locator('tbody tr').allInnerTexts()
  check('Reportes: 12 meses del año = API', monthRows.length === 12 && financial.meses.every((m, i) => monthRows[i].includes(usd(m.ingresos)) && monthRows[i].includes(usd(m.saldo))))
  const yearSum = financial.meses.reduce((s, m) => s + Number(m.ingresos), 0)
  check('Reportes: total anual = suma de los 12 meses del servidor', (await financialRegion.locator('.report-stat-income .report-stat-value').innerText()) === usd(yearSum))
  const citas = clinical.citas
  const shareText = await page.getByLabel('Citas médicas por estado').innerText()
  check('Reportes: citas por estado = API', [citas.pendientes, citas.programadas, citas.completadas, citas.canceladas].every((n) => shareText.includes(String(n))))
  await financialRegion.locator('.report-month').nth(now.getMonth()).focus()
  const focusedApi = financial.meses.find((m) => m.mes === now.getMonth() + 1)
  const tip = await page.locator('.report-tooltip').innerText()
  check('Reportes: el detalle del mes enfocado (gráfico) coincide con la API', [focusedApi.ingresos, focusedApi.egresos, focusedApi.saldo].every((v) => tip.includes(usd(v))), tip)
  let previousRequests = 0
  page.on('request', (r) => { if (r.url().includes(`/reportes/financieros?anio=${now.getFullYear() - 1}`)) previousRequests += 1 })
  await page.getByRole('button', { name: `Comparar con ${now.getFullYear() - 1}` }).click()
  await financialRegion.getByRole('columnheader', { name: `Saldo ${now.getFullYear() - 1}` }).waitFor({ timeout: 10000 })
  check('Reportes: la comparación pide el año anterior una sola vez', previousRequests === 1, previousRequests)
  const [csvDownload] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: `Exportar CSV: Reporte financiero ${now.getFullYear()}` }).click()])
  const fin = fs.readFileSync(await csvDownload.path(), 'utf8').replace(/^﻿/, '').split('\r\n')
  check('Reportes: CSV anual con 12 meses y columnas comparativas', fin.length === 13 && fin[0].includes(`Saldo ${now.getFullYear() - 1}`), fin[0])
  const previousYear = (await api('GET', `/reportes/financieros?anio=${now.getFullYear() - 1}`, null, token)).data
  const csvMatches = financial.meses.every((m) => { const cols = fin[m.mes].split(';'); const prev = previousYear.meses.find((p) => p.mes === m.mes); return Number(cols[1]) === Number(m.ingresos) && Number(cols[2]) === Number(m.egresos) && Number(cols[3]) === Number(m.saldo) && Number(cols[6]) === Number(prev.saldo) })
  check('Reportes: cada mes del CSV coincide con la API (año y año anterior, por número de mes)', csvMatches)
  await page.evaluate(() => { window.__prints = 0; window.print = () => { window.__prints += 1 } })
  await page.getByRole('button', { name: 'Imprimir' }).click(); await settle(page, 300)
  check('Reportes: «Imprimir» abre la impresión', (await page.evaluate(() => window.__prints)) === 1)
  await page.emulateMedia({ media: 'print' })
  check('Reportes: la vista de impresión oculta navegación y acciones', !(await page.locator('aside').first().isVisible()) && !(await page.getByRole('button', { name: 'Imprimir' }).isVisible()))
  const printOverflow = await page.evaluate(() => { const right = document.querySelector('.reports-page').getBoundingClientRect().right; return [...document.querySelectorAll('.report-panel *')].filter((el) => el.getBoundingClientRect().right > right + 1).length })
  const pdf = await page.pdf({ format: 'A4', printBackground: true })
  check('Reportes: impresión real (PDF A4) generada sin contenido fuera de la página', printOverflow === 0 && pdf.subarray(0, 5).toString() === '%PDF-' && pdf.length > 20000, { printOverflow, bytes: pdf.length })
  await page.emulateMedia({ media: 'screen' })
  // Impresión con un reporte fallido: aviso previo; cancelar no imprime; continuar imprime con el aviso.
  await page.route('**/api/reportes/ingresos**', (route) => route.abort())
  await page.reload(); await page.getByRole('region', { name: 'Reporte de ingresos' }).getByRole('button', { name: 'Reintentar' }).waitFor({ timeout: 15000 })
  await page.evaluate(() => { window.__prints = 0; window.print = () => { window.__prints += 1 } })
  await page.getByRole('button', { name: 'Imprimir' }).click()
  const incomplete = page.getByRole('alertdialog', { name: 'Hay reportes incompletos' })
  await incomplete.waitFor({ timeout: 15000 })
  const listed = /Reporte de ingresos: no se pudo cargar/.test(await incomplete.innerText())
  await incomplete.getByRole('button', { name: 'Cancelar' }).click(); await settle(page, 200)
  const cancelled = (await page.evaluate(() => window.__prints)) === 0
  await page.getByRole('button', { name: 'Imprimir' }).click()
  await incomplete.getByRole('button', { name: 'Imprimir igualmente' }).click(); await settle(page, 300)
  await page.emulateMedia({ media: 'print' })
  const warningPrinted = await page.locator('.report-print-warning').isVisible()
  await page.emulateMedia({ media: 'screen' })
  check('Reportes: con un reporte fallido avisa antes de imprimir, cancelar no imprime y el aviso sale en papel', listed && cancelled && (await page.evaluate(() => window.__prints)) === 1 && warningPrinted, { listed, cancelled, warningPrinted })
  await page.unroute('**/api/reportes/ingresos**')

  // 11. Axe y desbordamiento en 6 anchos (Caja con el mes actual, Reportes y el diálogo de egreso).
  for (const width of [375, 768, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 })
    for (const route of ['caja', 'reportes']) {
      await page.goto(`${BASE}/${route}`); await settle(page, 1200)
      if (route === 'reportes') { await page.getByRole('region', { name: 'Reporte financiero anual' }).scrollIntoViewIfNeeded(); await settle(page, 800) }
      const axe = await runAxe(page)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
      check(`${route} ${width}px: axe sin violaciones y sin desbordamiento`, axe.length === 0 && !overflow, { axe, overflow })
    }
    if (width === 375 || width === 1440) {
      await page.goto(`${BASE}/caja`); await settle(page)
      await page.getByRole('button', { name: 'Registrar egreso' }).first().click()
      // Axe mide el contraste con la opacidad actual: se espera al final de la animación de entrada.
      await page.getByRole('dialog', { name: 'Registrar egreso' }).waitFor(); await page.waitForTimeout(700)
      const axe = await runAxe(page)
      check(`caja ${width}px: diálogo de egreso sin violaciones`, axe.length === 0, axe)
      await page.keyboard.press('Escape')
    }
  }

  // 12. Asistente: sin Caja ni Reportes; el backend también lo impide.
  const assistant = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await authenticate(assistant, 'asistente')
  const pa = await assistant.newPage(); track(pa)
  for (const route of ['caja', 'reportes']) {
    await pa.goto(`${BASE}/${route}`); await settle(pa, 800)
    check(`asistente: /${route} por URL no muestra el módulo`, (await pa.getByRole('heading', { level: 1, name: route === 'caja' ? 'Caja' : 'Reportes' }).count()) === 0)
  }
  const nav = await pa.getByRole('navigation', { name: 'Navegación principal' }).innerText()
  check('asistente: el menú no ofrece Caja ni Reportes', !/\bCaja\b/.test(nav) && !/Reportes/.test(nav))
  const assistantToken = await apiToken('asistente')
  const denied = await Promise.all([api('GET', `/reportes/caja?periodo=dia&fecha=${today()}`, null, assistantToken), api('POST', '/egresos', { fecha: today(), concepto: 'No permitido', monto: 1 }, assistantToken), api('GET', '/reportes/financieros?anio=2026', null, assistantToken)])
  check('403: el backend rechaza Caja, egresos y reportes a la asistente', denied.every((r) => r.status === 403), denied.map((r) => r.status))

  check('sin errores JS, sin 5xx y sin diálogos nativos', errors.length === 0, errors)
  await browser.close()
  rec.save()
}

main().catch((error) => { console.error(error); process.exit(1) })
