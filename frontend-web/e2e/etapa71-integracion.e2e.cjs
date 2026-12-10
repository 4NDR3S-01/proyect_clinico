// Etapa 7.1 · integración con el backend 3a383c2 (aislado): notificaciones clínicas con el consumidor real de la cola,
// «Abrir solicitud» y programación desde la campana, permisos de la asistente, horario de atención en los formularios,
// cancelación de una solicitud pendiente por el paciente e historial de cierres de caja. Solo datos ficticios.
// La solicitud del paciente se hace por API (la app del paciente es la aplicación móvil, fuera de este alcance).
// Requiere el worker de la cola «eventos» del backend aislado en ejecución. Uso: node e2e/etapa71-integracion.e2e.cjs [archivo.json]
const { BASE, api, apiToken, assertDisposableEnvironment, authenticate, inspectBackend, launch, outputPath, psql, recorder, runAxe, settle } = require('./lib.cjs')

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const two = (n) => String(n).padStart(2, '0')
const clinicToday = () => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).map((x) => [x.type, x.value])); return { y: Number(p.year), m: Number(p.month), d: Number(p.day) } }
const weekday = (y, m, d) => new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay()

async function patientToken(rec) {
  // Cuenta de paciente ficticia (registro público + verificación marcada en la base desechable). Reutilizable.
  const cedula = '0971710071'
  const email = 'paciente.e2e71@example.test'
  const reg = await api('POST', '/auth/register-paciente', { nombres: 'Rosa Ficticia Integración', cedula, email, telefono: '0990007171', direccion: 'Dirección ficticia', fecha_nacimiento: '1985-05-05', password: process.env.QA_PASSWORD, password_confirmation: process.env.QA_PASSWORD })
  const { env } = inspectBackend()
  const sp = (env.DB_SEARCH_PATH || 'public').replace(/[^a-z0-9_,]/gi, '')
  psql(env, `SET search_path TO ${sp}; UPDATE users SET email_verified_at = now() WHERE email = '${email}' AND email_verified_at IS NULL;`)
  const login = await api('POST', '/auth/login', { username: cedula, password: process.env.QA_PASSWORD })
  rec.check('paciente ficticio disponible (registro o reutilización) e inicio de sesión por API', [201, 422].includes(reg.status) && login.status === 200, { registro: reg.status, login: login.status })
  return { token: login.data?.access_token, name: 'Rosa Ficticia Integración' }
}

async function waitNotification(doctorToken, citaId, present = true) {
  for (let i = 0; i < 40; i += 1) {
    const list = (await api('GET', '/notificaciones', null, doctorToken)).data?.data ?? []
    const found = list.find((n) => n.cita_id === citaId)
    if (present ? found : !found) return found ?? true
    await sleep(1000)
  }
  return null
}

async function newPage(browser, role, viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport, acceptDownloads: true })
  await authenticate(context, role)
  const page = await context.newPage()
  const errors = []
  const notificationCalls = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('dialog', (dialog) => { errors.push(`diálogo nativo ${dialog.type()}`); void dialog.dismiss() })
  page.on('request', (request) => { if (/\/api\/notificaciones(\?|$)/.test(request.url()) && request.method() === 'GET') notificationCalls.push(Date.now()) })
  page.on('response', (response) => { if (response.status() >= 500) errors.push(`HTTP ${response.status()} ${response.url()}`) })
  return { context, page, errors, notificationCalls }
}

async function main() {
  await assertDisposableEnvironment()
  const rec = recorder(process.argv[2] ?? outputPath('etapa71-integracion.json'))
  const browser = await launch()
  const doctorToken = await apiToken('doctora')
  const assistantToken = await apiToken('asistente')
  const created = []
  const patient = await patientToken(rec)

  try {
    // Sin solicitudes pendientes previas del paciente ficticio (el backend admite una sola).
    for (const entry of (await api('GET', '/agenda/mis-citas', null, patient.token)).data?.data ?? []) if (entry.estado === 'pendiente') await api('PUT', `/agenda/mis-citas/${entry.id}/cancelar`, {}, patient.token)

    // 1. Solicitud real del paciente → consumidor de la cola → notificación compartida.
    const request = await api('POST', '/agenda/solicitar-cita', {}, patient.token)
    const requestId = request.data?.data?.id
    created.push(requestId)
    const notification = await waitNotification(doctorToken, requestId)
    rec.check('solicitud del paciente por API y notificación creada por el consumidor de la cola', request.status === 201 && notification?.titulo === 'Nueva solicitud de cita', { status: request.status, notificacion: Boolean(notification) })

    // 2. La asistente ve la campana con el contador del servidor y abre la solicitud.
    {
      const { context, page, errors, notificationCalls } = await newPage(browser, 'asistente')
      await page.goto(`${BASE}/`); await settle(page, 800)
      const server = (await api('GET', '/notificaciones', null, assistantToken)).data
      const bell = page.getByRole('button', { name: /^Notificaciones/ })
      await bell.waitFor()
      const label = await bell.getAttribute('aria-label')
      rec.check('campana en la cabecera con el contador real (no_leidas del servidor)', label === `Notificaciones, ${server.no_leidas === 0 ? 'ninguna sin leer' : `${server.no_leidas} sin leer`}`, { label, no_leidas: server.no_leidas })
      rec.check('una sola consulta de notificaciones al cargar (sin peticiones duplicadas)', notificationCalls.length === 1, notificationCalls.length)
      await bell.click()
      const panel = page.getByRole('dialog', { name: 'Notificaciones clínicas' })
      await panel.waitFor()
      rec.check('panel de notificaciones: Axe sin violaciones', (await runAxe(page)).length === 0)
      rec.check('el panel no ofrece marcado masivo ni eliminación (no existen en el backend)', (await panel.getByRole('button', { name: /todas|eliminar|borrar/i }).count()) === 0)
      const item = panel.getByRole('listitem').filter({ hasText: `${patient.name} solicitó una cita` }).first()
      await item.waitFor({ timeout: 10000 })
      rec.check('la notificación aparece como «sin leer» con su mensaje', /\(sin leer\)/.test(await item.innerText()))
      await item.getByRole('button', { name: 'Abrir solicitud' }).click()
      await page.waitForURL(/\/citas-medicas$/)
      const row = page.locator(`[data-request-id="${requestId}"]`)
      await row.waitFor({ timeout: 15000 })
      rec.check('«Abrir solicitud» lleva a Citas médicas, pestaña de solicitudes, con la solicitud resaltada', (await page.getByRole('tab', { name: /Solicitudes pendientes/ }).getAttribute('aria-selected')) === 'true' && (await row.getAttribute('aria-current')) === 'true')
      const marked = ((await api('GET', '/notificaciones', null, doctorToken)).data?.data ?? []).find((n) => n.id === notification?.id)
      rec.check('al abrirla queda marcada como leída en el servidor (compartida con la doctora)', Boolean(marked?.leida_en))

      // Programar la solicitud desde la interfaz (la asistente puede hacerlo con el backend 3a383c2).
      const t = clinicToday()
      const last = new Date(Date.UTC(t.y, t.m, 0)).getUTCDate()
      let day = null
      for (let d = t.d + 1; d <= last && !day; d += 1) if (![0, 6].includes(weekday(t.y, t.m, d))) day = d
      if (day) {
        await row.getByRole('button', { name: 'Programar' }).click()
        const dialog = page.getByRole('dialog', { name: 'Programar solicitud' })
        await dialog.waitFor()
        await dialog.getByRole('button', { name: new RegExp(`^Seleccionar ${day} de`) }).first().click()
        const minute = 10 + (Number(String(Date.now()).slice(-2)) % 40)
        const start = `17:${two(minute)}`; const end = `17:${two(minute + 5)}`
        await dialog.getByLabel('Hora de inicio').fill(start)
        await dialog.getByLabel('Hora de fin').fill(end)
        rec.check('horario de atención visible al programar, sin advertencia para una franja válida', /Horario de atención/.test(await dialog.innerText()) && !/Fuera del horario de atención/.test(await dialog.innerText()))
        const response = page.waitForResponse((r) => r.url().includes(`/agenda/solicitud/${requestId}/programar`), { timeout: 15000 })
        await dialog.getByRole('button', { name: 'Guardar' }).click()
        const status = (await response).status()
        await settle(page, 600)
        const after = (await api('GET', `/agenda/${requestId}`, null, doctorToken)).data?.data
        rec.check('la asistente programa la solicitud y el servidor la confirma', status === 200 && after?.estado === 'programada' && after?.fecha?.slice(0, 10) === `${t.y}-${two(t.m)}-${two(day)}`, { status, estado: after?.estado })
        // Detalle de la cita: sin datos clínicos para la asistente.
        await page.getByRole('tab', { name: /Citas/ }).first().click(); await settle(page, 500)
      } else rec.check('programación omitida: no quedan días laborables en el mes en curso', true)
      rec.check('asistente en Citas médicas: sin errores JS ni 5xx', errors.length === 0, errors)
      await context.close()
    }

    // 3. Cancelación de una solicitud pendiente por el paciente → la notificación desaparece y la UI lo refleja.
    {
      const second = await api('POST', '/agenda/solicitar-cita', {}, patient.token)
      const secondId = second.data?.data?.id
      created.push(secondId)
      const shown = await waitNotification(doctorToken, secondId)
      const cancel = await api('PUT', `/agenda/mis-citas/${secondId}/cancelar`, {}, patient.token)
      const gone = await waitNotification(doctorToken, secondId, false)
      rec.check('el paciente cancela su solicitud pendiente y el backend borra la notificación', Boolean(shown) && cancel.status === 200 && gone === true, { cancel: cancel.status })
      const { context, page, errors } = await newPage(browser, 'doctora')
      await page.goto(`${BASE}/citas-medicas`, { waitUntil: 'domcontentloaded' })
      await page.evaluate((id) => history.replaceState({ usr: { solicitud: id }, key: 'e2e', idx: 0 }, ''), secondId)
      await page.reload(); await settle(page, 800)
      rec.check('una solicitud cancelada abierta desde su notificación muestra el aviso «ya no está pendiente»', await page.getByText('La solicitud de la notificación ya no está pendiente').count() === 1)
      await page.getByRole('button', { name: /^Notificaciones/ }).click()
      const panel = page.getByRole('dialog', { name: 'Notificaciones clínicas' })
      await panel.waitFor()
      await settle(page, 400)
      rec.check('la notificación de la solicitud cancelada ya no figura en la campana', (await panel.getByRole('listitem').filter({ hasText: `${patient.name} solicitó una cita` }).filter({ hasText: '(sin leer)' }).count()) === 0)
      rec.check('doctora: sin errores JS ni 5xx', errors.length === 0, errors)
      await context.close()
    }

    // 4. Agenda de la asistente: sin actividad personal ni eliminación; horario de atención anticipado.
    {
      const { context, page, errors } = await newPage(browser, 'asistente')
      const posts = []
      page.on('request', (r) => { if (r.url().includes('/api/agenda/cita-medica') && r.method() === 'POST') posts.push(r.url()) })
      await page.goto(`${BASE}/agenda`); await settle(page, 800)
      rec.check('asistente: la Agenda se muestra (ya no es una ruta restringida)', await page.getByRole('group', { name: 'Vista de la agenda' }).count() === 1)
      const t = clinicToday()
      const last = new Date(Date.UTC(t.y, t.m, 0)).getUTCDate()
      let weekend = null
      for (let d = 1; d <= last && !weekend; d += 1) if ([0, 6].includes(weekday(t.y, t.m, d))) weekend = d
      const dayButton = page.getByRole('button', { name: new RegExp(`^Seleccionar ${weekend} de .*sin atención`) })
      rec.check('los fines de semana se marcan «sin atención» en el calendario', await dayButton.count() === 1)
      let workday = null
      for (let d = t.d + 1; d <= last && !workday; d += 1) if (![0, 6].includes(weekday(t.y, t.m, d))) workday = d
      if (workday) {
        await page.getByRole('button', { name: new RegExp(`^Seleccionar ${workday} de`) }).click()
        const form = page.getByRole('form', { name: 'Agendar cita médica' })
        await form.waitFor({ timeout: 10000 })
        rec.check('formulario de la asistente: sin «Actividad personal» y con el horario de atención visible', await form.getByRole('button', { name: 'Actividad personal' }).count() === 0 && /Horario de atención: Lunes a viernes, de 08:00 a 18:00/.test(await form.innerText()))
        await form.getByRole('combobox', { name: 'Buscar paciente' }).fill('Rosa')
        await form.getByRole('option', { name: /Rosa Ficticia Integración/ }).first().click({ timeout: 15000 })
        await form.getByLabel('Hora de inicio').fill('07:00')
        await form.getByLabel('Hora de fin').fill('07:30')
        await form.getByRole('button', { name: /Guardar/ }).click()
        await settle(page, 400)
        rec.check('una cita a las 07:00 se rechaza en el formulario con el mensaje del servidor y sin enviar la petición', /El horario de atención es de 08:00 a 18:00\./.test(await form.innerText()) && posts.length === 0, posts.length)
        await form.getByRole('button', { name: 'Cancelar' }).click()
      }
      await page.getByRole('button', { name: 'Semana' }).click(); await settle(page, 600)
      rec.check('vista semanal: leyenda del horario de atención y franjas rayadas fuera de horario', await page.locator('.agenda-timegrid-legend').count() === 1 && await page.locator('.agenda-offhours').count() > 0)
      rec.check('agenda de la asistente: Axe sin violaciones', (await runAxe(page)).length === 0)
      rec.check('agenda de la asistente: sin errores JS ni 5xx', errors.length === 0, errors)
      await context.close()
    }

    // 5. Cierres de caja (doctora): historial real, filtro, paginación y CSV de la página visible.
    {
      const { context, page, errors } = await newPage(browser, 'doctora')
      await page.goto(`${BASE}/caja`); await settle(page, 800)
      const section = page.getByRole('region', { name: 'Cierres de caja' }).or(page.locator('section[aria-labelledby="cash-closures-title"]'))
      await section.first().waitFor({ timeout: 15000 })
      const server = (await api('GET', '/reportes/cierres?per_page=20', null, doctorToken)).data
      const rows = await section.first().locator('tbody tr').count()
      rec.check('historial de cierres con las filas reales de la primera página', rows === server.data.length && server.data.length > 0, { filas: rows, servidor: server.data.length, total: server.total })
      rec.check('sin botón de cierre manual ni totales sumados entre períodos', await section.first().getByRole('button', { name: /cerrar caja|generar cierre/i }).count() === 0 && await section.first().locator('tfoot').count() === 0)
      const first = server.data[0]
      if (first) rec.check('importes del primer cierre iguales a los del servidor', (await section.first().locator('tbody tr').first().innerText()).includes(Number(first.saldo).toLocaleString('en-US', { minimumFractionDigits: 2 })), first)
      await section.first().getByRole('button', { name: 'Diarios' }).click(); await settle(page, 600)
      const daily = (await api('GET', '/reportes/cierres?periodo=dia&per_page=20', null, doctorToken)).data
      rec.check('filtro «Diarios» consultado al servidor', await section.first().locator('tbody tr').count() === daily.data.length)
      const download = page.waitForEvent('download', { timeout: 10000 })
      await section.first().getByRole('button', { name: 'Exportar CSV de esta página' }).click()
      const file = await download
      rec.check('CSV con alcance explícito (página y período en el nombre)', file.suggestedFilename() === 'cierres-caja-dia-pagina-1.csv', file.suggestedFilename())
      rec.check('Caja con cierres: Axe sin violaciones', (await runAxe(page)).length === 0)
      rec.check('Caja: sin errores JS ni 5xx', errors.length === 0, errors)
      await context.close()
    }

    // 6. Panel de notificaciones a 375 px: sin desbordamiento horizontal.
    {
      const { context, page } = await newPage(browser, 'doctora', { width: 375, height: 812 })
      await page.goto(`${BASE}/`); await settle(page, 600)
      await page.getByRole('button', { name: /^Notificaciones/ }).click()
      await page.getByRole('dialog', { name: 'Notificaciones clínicas' }).waitFor()
      rec.check('375 px: panel de notificaciones sin desbordamiento horizontal', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
      await context.close()
    }
  } finally {
    // Limpieza: elimina las citas creadas por este guion (las notificaciones no se pueden borrar: no hay endpoint).
    for (const id of created.filter(Boolean)) { const r = await api('GET', `/agenda/${id}`, null, doctorToken); if (r.status === 200) await api('DELETE', `/agenda/${id}`, null, doctorToken) }
    const left = await Promise.all(created.filter(Boolean).map(async (id) => (await api('GET', `/agenda/${id}`, null, doctorToken)).status))
    rec.check('limpieza: las citas ficticias de este guion ya no existen', left.every((status) => status === 404), left)
    await browser.close()
  }
  rec.save()
}

main().catch((error) => { console.error(error); process.exit(1) })
