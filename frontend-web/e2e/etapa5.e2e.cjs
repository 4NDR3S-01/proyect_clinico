// Etapa 5 contra el backend AISLADO: Agenda por franjas, buscador global, resumen, acciones contextuales e impresión.
// Crea y elimina registros ficticios propios (bloqueos personales con sufijo único); no toca datos de otros guiones.
'use strict'
const { BASE, assertDisposableEnvironment, api, apiToken, authenticate, launch, outputPath, settle, recorder, runAxe } = require('./lib.cjs')

const PATIENT = { codigo: '002' }
const WIDTHS = [375, 768, 1024, 1280, 1440, 1920]

async function main() {
  await assertDisposableEnvironment()
  const rec = recorder(process.argv[2] ?? outputPath('etapa5.json'))
  const { check } = rec
  const token = await apiToken('doctora')
  const assistantToken = await apiToken('asistente')
  const sfx = String(Date.now()).slice(-6)
  const blockA = `Bloqueo E2E 5.1 ${sfx} A`
  const blockB = `Bloqueo E2E 5.1 ${sfx} B`
  const patients = (await api('GET', `/pacientes?buscar=${PATIENT.codigo}`, null, token)).data.data
  const patient = patients.find((p) => p.codigo_paciente === PATIENT.codigo)
  check('datos ficticios: paciente 002 disponible en el entorno aislado', Boolean(patient))
  const monthEntries = async (mes, anio) => (await api('GET', `/agenda?mes=${mes}&anio=${anio}`, null, token)).data.data
  const ours = async () => [...await monthEntries(12, 2026), ...await monthEntries(1, 2027)].filter((e) => e.descripcion === blockA || e.descripcion === blockB)

  const browser = await launch()
  const errors = []
  const track = (page) => { page.on('pageerror', (e) => errors.push(e.message)); page.on('response', (r) => { if (r.status() >= 500) errors.push(`HTTP ${r.status()} ${r.url()}`) }); page.on('dialog', (d) => { errors.push(`diálogo nativo: ${d.message()}`); void d.dismiss() }) }
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await authenticate(context, 'doctora')
  await context.addInitScript(() => { window.__prints = 0; window.print = () => { window.__prints += 1 } })
  const page = await context.newPage(); track(page)
  const agendaCalls = []
  const patientSearches = []
  page.on('request', (r) => {
    const url = new URL(r.url())
    if (url.pathname === '/api/agenda' && url.searchParams.get('mes')) agendaCalls.push(`${url.searchParams.get('mes')}/${url.searchParams.get('anio')}`)
    if (url.pathname === '/api/pacientes' && url.searchParams.has('buscar')) patientSearches.push(url.searchParams.get('buscar'))
  })
  const viewGroup = () => page.getByRole('group', { name: 'Vista de la agenda' })

  try {
    // ── 5.1 Agenda: semana entre dos años, operaciones reales y detalle ──
    await page.goto(`${BASE}/agenda`); await settle(page)
    await viewGroup().getByRole('button', { name: 'Semana' }).click(); await settle(page)
    const weekStart = new Date(); weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7))
    check('5.1 semana actual: rótulo del período y 7 columnas', (await page.locator('.agenda-timegrid-day').count()) === 7)
    check('5.1 indicador de hora actual solo en la columna de hoy', (await page.locator('.agenda-timegrid-column[data-today="true"] .agenda-now').count()) === 1 && (await page.locator('.agenda-now').count()) === 1)
    // Ir a la semana del 28 dic 2026 – 3 ene 2027.
    const target = new Date(2026, 11, 28)
    const weeks = Math.round((target - new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate())) / (7 * 86400000))
    agendaCalls.length = 0
    for (let i = 0; i < weeks; i++) await page.getByRole('button', { name: 'Semana siguiente' }).click()
    await settle(page, 600)
    check('5.1 semana entre años: «28 dic 2026 – 3 ene 2027»', (await page.locator('.agenda-period-label').innerText()) === '28 dic 2026 – 3 ene 2027')
    check('5.1 consulta enero de 2027 una sola vez y nunca repite diciembre', agendaCalls.filter((c) => c === '1/2027').length === 1 && agendaCalls.filter((c) => c === '12/2026').length <= 1, agendaCalls)

    // Alta real con el formulario existente desde «+» de dos días de meses distintos.
    for (const [date, label, desc] of [['2026-12-31', 'jueves', blockA], ['2027-01-02', 'sábado', blockB]]) {
      const [y, m, d] = date.split('-').map(Number)
      await page.getByRole('button', { name: new RegExp(`Agendar el ${label} ${d} de ${m === 12 ? 'diciembre' : 'enero'} de ${y}`) }).click()
      const form = page.getByRole('form', { name: 'Agendar cita médica' })
      await form.waitFor()
      await form.getByRole('button', { name: 'Actividad personal' }).click()
      const personal = page.getByRole('form', { name: 'Agendar actividad personal' })
      await personal.getByLabel('Hora de inicio').fill('06:10')
      await personal.getByLabel('Hora de fin').fill('06:40')
      await personal.getByLabel('Descripción').fill(desc)
      await personal.getByRole('button', { name: 'Guardar actividad' }).dblclick()
      await personal.waitFor({ state: 'hidden', timeout: 20000 })
      await settle(page, 500)
    }
    const created = await ours()
    check('5.1 doble clic: un solo registro por alta, persistido en diciembre y enero', created.length === 2 && created.some((e) => e.fecha.startsWith('2026-12-31')) && created.some((e) => e.fecha.startsWith('2027-01-02')), created.map((e) => e.fecha))
    const grid = page.getByRole('region', { name: 'Horario de la semana' })
    check('5.1 ambos bloqueos aparecen en la semana con su estado («Bloqueo de horario»)', (await grid.getByRole('button', { name: new RegExp(`Bloqueo de horario: ${blockA}`) }).count()) === 1 && (await grid.getByRole('button', { name: new RegExp(`Bloqueo de horario: ${blockB}`) }).count()) === 1)
    check('5.1 aviso de éxito tras guardar', await page.getByRole('status').filter({ hasText: 'Actividad personal registrada correctamente.' }).count() > 0)

    // Detalle con teclado y retorno del foco.
    const eventB = grid.getByRole('button', { name: new RegExp(blockB) })
    await eventB.focus(); await page.keyboard.press('Enter')
    const detail = page.getByRole('dialog', { name: 'Detalle del registro' })
    await detail.waitFor(); await page.waitForTimeout(400)
    check('5.1 detalle: fecha y horario reales', /sábado, 2 de enero de 2027/i.test(await detail.innerText()) && /06:10–06:40 · 30 min/.test(await detail.innerText()))
    check('5.1 detalle: Axe sin violaciones', (await runAxe(page)).length === 0)
    await page.keyboard.press('Escape'); await page.waitForTimeout(300)
    check('5.1 Escape devuelve el foco al bloque', await page.evaluate(() => document.activeElement?.classList.contains('agenda-event')))

    // Persistencia tras recargar (la vista vuelve a construirse desde el servidor).
    await page.reload(); await settle(page)
    const palette = page.getByRole('dialog', { name: 'Buscar en el sistema' })
    await viewGroup().getByRole('button', { name: 'Semana' }).click()
    for (let i = 0; i < weeks; i++) await page.getByRole('button', { name: 'Semana siguiente' }).click()
    await settle(page, 600)
    check('5.1 tras recargar, los bloqueos siguen en la semana entre años', (await page.getByRole('region', { name: 'Horario de la semana' }).getByRole('button', { name: new RegExp(`${blockA}|${blockB}`) }).count()) === 2)

    // Eliminación real con la confirmación existente.
    await page.getByRole('region', { name: 'Horario de la semana' }).getByRole('button', { name: new RegExp(blockA) }).click()
    await detail.getByRole('button', { name: 'Eliminar' }).click()
    const confirmDelete = page.getByRole('dialog', { name: 'Eliminar registro' })
    await confirmDelete.getByRole('button', { name: 'Eliminar' }).click()
    await confirmDelete.waitFor({ state: 'hidden', timeout: 20000 }); await settle(page, 500)
    const afterDelete = await ours()
    check('5.1 eliminar desde el detalle borra solo ese registro en el servidor', afterDelete.length === 1 && afterDelete[0].descripcion === blockB)
    check('5.1 la semana se actualiza sin el bloqueo eliminado', (await page.getByRole('region', { name: 'Horario de la semana' }).getByRole('button', { name: new RegExp(blockA) }).count()) === 0)

    // Semana entre marzo y abril de 2027 con abril sin poder consultarse: esos días quedan «No consultado», nunca libres.
    const april = /\/api\/agenda\?mes=4&anio=2027/
    await page.route(april, (route) => route.abort('failed'))
    for (let i = 0; i < 13; i++) await page.getByRole('button', { name: 'Semana siguiente' }).click()
    await settle(page, 800)
    const label = await page.locator('.agenda-period-label').innerText()
    const unavailable = await page.locator('.agenda-timegrid-column[data-status="error"]').count()
    const consulted = await page.locator('.agenda-timegrid-day .agenda-timegrid-count').allInnerTexts()
    const freeDays = await page.locator('.agenda-timegrid-free').count()
    check('5.1 semana 29 mar – 4 abr 2027 con abril sin consultar: 4 días «No consultado», 3 «Sin registros» y aviso', label === '29 mar – 4 abr 2027' && unavailable === 4 && freeDays === 3 && consulted.filter((t) => t === 'Sin consultar').length === 4 && (await page.getByRole('alert').filter({ hasText: 'no se muestran como libres' }).count()) === 1, { label, unavailable, freeDays, consulted })
    await page.unroute(april)
    await page.getByRole('alert').filter({ hasText: 'no se muestran como libres' }).getByRole('button', { name: 'Reintentar' }).click()
    await settle(page, 800)
    check('5.1 «Reintentar» consulta abril y quita el aviso', (await page.locator('.agenda-timegrid-column[data-status="error"]').count()) === 0 && (await page.getByRole('alert').filter({ hasText: 'no se muestran como libres' }).count()) === 0)

    // ── 5.2 Buscador global ──
    await page.goto(`${BASE}/`); await settle(page)
    const trigger = page.getByRole('button', { name: 'Buscar en el sistema' })
    await trigger.focus(); await page.keyboard.press('Control+k')
    await palette.waitFor(); await page.waitForTimeout(400)
    check('5.2 Ctrl+K abre la paleta con la búsqueda enfocada', await page.evaluate(() => document.activeElement?.getAttribute('role') === 'combobox'))
    check('5.2 paleta: Axe sin violaciones', (await runAxe(page)).length === 0)
    patientSearches.length = 0
    await page.keyboard.type('Ficti', { delay: 30 })
    await palette.getByRole('group', { name: 'Pacientes' }).waitFor({ timeout: 15000 })
    check('5.2 escritura rápida: una sola consulta de pacientes (espera y cancelación)', patientSearches.length === 1 && patientSearches[0] === 'Ficti', patientSearches)
    await page.keyboard.press('Escape'); await page.waitForTimeout(300)
    check('5.2 Escape cierra y devuelve el foco al disparador', await page.evaluate(() => document.activeElement?.getAttribute('aria-label') === 'Buscar en el sistema'))
    await page.keyboard.press('Control+k'); await palette.waitFor()
    await page.keyboard.type('Lucía Ficticia Mora')
    await palette.getByRole('option', { name: /Lucía Ficticia Mora/ }).waitFor({ timeout: 15000 })
    check('5.2 el primer resultado activo es el paciente buscado', /Lucía Ficticia Mora/.test(await palette.locator('[role="option"][aria-selected="true"]').innerText()))
    await page.keyboard.press('Enter')
    await page.waitForURL(/\/pacientes\/[^/]+$|\/pacientes\/[^/]+\/historial$/, { timeout: 15000 })
    check('5.2 Enter abre el expediente del paciente', page.url().includes(`/pacientes/${patient.id}`))
    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + Object.keys(sessionStorage).join(','))
    check('5.2 sin nombres ni búsquedas en el almacenamiento del navegador', !/Ficti|Lucía|002/.test(stored) && !/buscar|search/i.test(stored), stored.replace(/\d+\|[\w]+/g, '<token>'))
    await page.keyboard.press('Control+k'); await palette.waitFor()
    await page.keyboard.type('registrar paciente'); await page.keyboard.press('Enter')
    check('5.2 acción rápida abre el formulario existente sin guardar', await page.getByRole('dialog', { name: 'Registrar paciente' }).waitFor({ timeout: 15000 }).then(() => true, () => false))
    await page.getByRole('dialog', { name: 'Registrar paciente' }).getByRole('button', { name: 'Cancelar' }).click().catch(() => {})
    await settle(page)

    // ── 5.3 Resumen y 5.4 acción contextual ──
    await page.goto(`${BASE}/pacientes/${patient.id}/resumen`)
    await page.locator('.summary-timeline > li').first().waitFor({ timeout: 30000 })
    await page.waitForFunction(() => document.querySelectorAll('.summary-status-text').length === 4, null, { timeout: 30000 }).catch(() => {})
    const statusTexts = await page.locator('.summary-status-text').allInnerTexts()
    check('5.3 resumen: estado real de datos, historia, odontograma y evidencias', statusTexts.length === 4 && /Registrada/.test(statusTexts[1]) && /piezas anotadas/.test(statusTexts[2]), statusTexts)
    const appointments = (await api('GET', '/agenda?tipo=cita_medica', null, token)).data.data.filter((e) => e.paciente_id === patient.id && e.tipo === 'cita_medica')
    const timelineCount = await page.locator('.summary-timeline > li').count()
    check('5.3 línea de tiempo con los registros reales (citas incluidas)', timelineCount >= Math.min(8, appointments.length), { timelineCount, appointments: appointments.length })
    check('5.3 resumen: Axe sin violaciones', (await runAxe(page)).length === 0)
    await page.getByRole('button', { name: 'Programar cita' }).click()
    const prefill = page.getByRole('form', { name: 'Agendar cita médica' })
    await prefill.waitFor({ timeout: 15000 })
    check('5.4 «Programar cita» abre la Agenda con el paciente seleccionado', /Lucía Ficticia Mora · Código: 002/.test(await prefill.getByRole('status').first().innerText()))
    await prefill.getByRole('button', { name: 'Cancelar' }).click()

    // ── 5.4 accesos al expediente desde registros relacionados ──
    await page.goto(`${BASE}/actividades`); await settle(page)
    await page.getByRole('group', { name: 'Período' }).getByRole('button', { name: 'Año' }).click()
    await page.getByRole('button', { name: 'Aplicar filtros' }).click(); await settle(page, 600)
    const activityLink = page.getByRole('link', { name: /Abrir expediente de / }).first()
    const activityWithPatient = (await api('GET', `/actividades?anio=${new Date().getFullYear()}`, null, token)).data.data.some((a) => a.paciente)
    await activityLink.waitFor({ timeout: 30000 }).catch(() => {})
    check('5.4 Actividades: enlace al expediente en filas con paciente', activityWithPatient && await activityLink.count() > 0, { activityWithPatient })
    if (await activityLink.count()) { await activityLink.click(); await page.waitForURL(/\/pacientes\//); check('5.4 el enlace de Actividades abre el expediente', /\/pacientes\/[^/]+/.test(page.url())) }
    await page.goto(`${BASE}/citas-medicas`); await settle(page)
    const detailButton = page.getByRole('button', { name: 'Ver detalles' }).first()
    if (await detailButton.count()) {
      await detailButton.click(); await settle(page, 300)
      check('5.4 Citas médicas: el detalle enlaza al expediente cuando hay paciente', await page.getByRole('dialog', { name: 'Detalles de la cita' }).getByRole('link', { name: /Abrir expediente de / }).count() + await page.locator('[aria-label="Detalles de la cita"]').getByRole('link', { name: /Abrir expediente de / }).count() > 0)
    }

    // ── 5.5 Impresión ──
    await page.goto(`${BASE}/pacientes/${patient.id}/imprimir`)
    await page.locator('.record-print-table').first().waitFor({ timeout: 30000 })
    const doc = page.getByRole('article', { name: 'Vista previa' })
    check('5.5 vista previa sin datos de contacto por defecto', !(await doc.innerText()).includes(patient.telefono ?? '§'))
    check('5.5 identificación, fecha de generación y nota sin firma ni sello', /Expediente clínico/.test(await doc.innerText()) && /Generado el/.test(await doc.innerText()) && /No incluye firma ni sello profesional/.test(await doc.innerText()))
    await page.getByRole('button', { name: 'Imprimir' }).click(); await page.waitForTimeout(400)
    check('5.5 expediente completo: imprime sin aviso', (await page.evaluate(() => window.__prints)) === 1 && (await doc.getByRole('note').count()) === 0)
    await page.emulateMedia({ media: 'print' })
    const hidden = await page.evaluate(() => [...document.querySelectorAll('aside, .admin-header, .record-print-controls, .patients-record')].every((el) => getComputedStyle(el).display === 'none'))
    const pdf = await page.pdf({ format: 'A4', printBackground: true })
    await page.emulateMedia({ media: 'screen' })
    check('5.5 impresión real (motor de Chrome): oculta la aplicación y genera el PDF A4', hidden && pdf.length > 10000, { bytes: pdf.length })
    // Expediente incompleto: la consulta del odontograma falla.
    await page.route('**/api/odontogramas/**', (route) => route.abort('failed'))
    await page.reload(); await page.getByRole('article', { name: 'Vista previa' }).waitFor()
    await page.getByText('No se pudo consultar esta sección', { exact: false }).waitFor({ timeout: 30000 })
    await page.evaluate(() => { window.__prints = 0 })
    await page.getByRole('button', { name: 'Imprimir' }).click()
    const incomplete = page.getByRole('alertdialog', { name: 'Hay secciones incompletas' })
    await incomplete.waitFor()
    await incomplete.getByRole('button', { name: 'Cancelar' }).click(); await page.waitForTimeout(300)
    check('5.5 incompleto: avisa y «Cancelar» no imprime', (await page.evaluate(() => window.__prints)) === 0)
    await page.getByRole('button', { name: 'Imprimir' }).click()
    await incomplete.getByRole('button', { name: 'Imprimir igualmente' }).click(); await page.waitForTimeout(400)
    check('5.5 incompleto: «Imprimir igualmente» imprime con el aviso en el documento', (await page.evaluate(() => window.__prints)) === 1 && /Documento incompleto: no se pudo consultar Odontograma/.test(await page.getByRole('article', { name: 'Vista previa' }).innerText()))
    await page.unroute('**/api/odontogramas/**')

    // ── Axe y desbordamiento en 6 anchos ──
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: width < 700 ? 812 : 900 })
      const fails = []
      for (const [name, url, prepare] of [
        ['agenda semana', '/agenda', async () => viewGroup().getByRole('button', { name: 'Semana' }).click()],
        ['agenda día', '/agenda', async () => viewGroup().getByRole('button', { name: 'Día' }).click()],
        ['resumen', `/pacientes/${patient.id}/resumen`, async () => page.locator('.summary-timeline > li').first().waitFor({ timeout: 30000 })],
        ['imprimir', `/pacientes/${patient.id}/imprimir`, async () => page.locator('.record-print-table').first().waitFor({ timeout: 30000 })],
        ['paleta', '/', async () => { await page.keyboard.press('Control+k'); await palette.waitFor(); await page.waitForTimeout(400) }],
      ]) {
        await page.goto(`${BASE}${url}`); await settle(page, 300); await prepare(); await settle(page, 400)
        const axe = await runAxe(page)
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
        if (axe.length || overflow) fails.push({ name, axe, overflow })
      }
      check(`Axe y desbordamiento a ${width}px (agenda semana/día, resumen, impresión, paleta)`, fails.length === 0, fails)
    }
    await context.close()

    // ── Asistente ──
    const ca = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    await authenticate(ca, 'asistente')
    const pa = await ca.newPage(); track(pa)
    await pa.goto(`${BASE}/`); await settle(pa)
    await pa.keyboard.press('Control+k')
    const pal = pa.getByRole('dialog', { name: 'Buscar en el sistema' }); await pal.waitFor()
    const options = await pal.getByRole('option').allInnerTexts()
    // Etapa 7.1 · backend 3a383c2: la asistente consulta la agenda y registra citas (rol doctora|asistente en /agenda).
    check('asistente: la paleta ofrece Agenda, Citas médicas y «Programar cita», pero no Caja, Reportes, Usuarios ni acciones de la doctora', !options.some((o) => /^(Caja|Reportes|Usuarios|Configuración|Mis servicios|Registrar egreso|Registrar actividad)/.test(o)) && ['Agenda', 'Citas médicas', 'Programar cita', 'Registrar paciente'].every((name) => options.some((o) => o.startsWith(name))), options.map((o) => o.split('\n')[0]))
    await pa.keyboard.press('Escape')
    await pa.goto(`${BASE}/pacientes/${patient.id}/resumen`)
    await pa.locator('.summary-timeline > li').first().waitFor({ timeout: 30000 })
    check('asistente: el resumen marca citas y diagnósticos «No disponible para tu rol»', (await pa.getByText('No disponible para tu rol.').count()) === 3)
    await pa.goto(`${BASE}/pacientes/${patient.id}/imprimir`); await settle(pa)
    check('asistente: la impresión no ofrece secciones de la doctora', (await pa.getByRole('checkbox', { name: /Diagnósticos y tratamientos|Historial de citas/ }).count()) === 0)
    // Etapa 7.1 · la asistente consulta la agenda; las operaciones exclusivas de la doctora siguen rechazadas por el backend.
    const allowed = await api('GET', '/agenda?tipo=cita_medica', null, assistantToken)
    check('backend 3a383c2: la asistente consulta las citas médicas (200)', allowed.status === 200, allowed.status)
    const stillDenied = await Promise.all([api('POST', '/agenda/personal', { fecha: '2026-12-31', hora_inicio: '06:00', hora_fin: '06:30', descripcion: 'No permitida' }, assistantToken), api('GET', '/reportes/caja', null, assistantToken), api('GET', '/reportes/cierres', null, assistantToken)])
    check('403: el backend sigue rechazando a la asistente eventos personales, Caja y cierres', stillDenied.every((r) => r.status === 403), stillDenied.map((r) => r.status))
    await pa.goto(`${BASE}/agenda`); await settle(pa)
    check('asistente: /agenda muestra la Agenda sin «Actividad personal»', (await pa.getByRole('group', { name: 'Vista de la agenda' }).count()) === 1 && (await pa.getByRole('button', { name: 'Actividad personal' }).count()) === 0)
    await ca.close()

    check('sin errores JS, sin 5xx y sin diálogos nativos', errors.length === 0, errors)
  } finally {
    // Limpieza: elimina por API cualquier bloqueo ficticio de este guion que haya quedado.
    for (const entry of await ours()) await api('DELETE', `/agenda/${entry.id}`, null, token)
    check('limpieza: no quedan registros ficticios de este guion', (await ours()).length === 0)
    await browser.close()
    rec.save()
  }
}

main().catch((error) => { console.error(error); process.exit(1) })
