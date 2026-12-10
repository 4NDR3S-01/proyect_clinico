// Etapa 7 · Casos adversos sobre el build de producción y el backend aislado.
// Conexión perdida y recuperada, 401/403/404/422/500 (simulados donde el backend real no los produce a demanda),
// respuestas lentas e incompletas, doble clic, navegación durante una operación, sesiones consecutivas en la misma
// pestaña y concurrencia real entre dos sesiones (409 de la agenda). Crea y elimina sus propios registros ficticios.
// Uso: node e2e/etapa7-adversos.e2e.cjs [archivo.json]
const { BASE, API, api, apiToken, assertDisposableEnvironment, authenticate, launch, login, outputPath, recorder, settle } = require('./lib.cjs')

const json = (status, body) => ({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) })
const two = (n) => String(n).padStart(2, '0')
const dayKey = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`

async function newPage(browser, role, { viewport = { width: 1440, height: 900 }, auth = true } = {}) {
  const context = await browser.newContext({ viewport })
  if (auth) await authenticate(context, role)
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('dialog', (dialog) => { errors.push(`diálogo nativo ${dialog.type()}`); void dialog.dismiss() })
  return { context, page, errors }
}

async function main() {
  await assertDisposableEnvironment()
  const rec = recorder(process.argv[2] ?? outputPath('etapa7-adversos.json'))
  const browser = await launch()
  const doctorToken = await apiToken('doctora')
  const { data: patients } = await api('GET', '/pacientes?per_page=2', null, doctorToken)
  const [patientA, patientB] = patients.data
  const sfx = Date.now().toString().slice(-6)

  try {
    // 1. Sin conexión al abrir un módulo aún no descargado → aviso dentro del layout; al reconectar, el resto funciona.
    {
      const { context, page, errors } = await newPage(browser, 'doctora')
      await page.goto(`${BASE}/`); await page.getByRole('heading', { name: 'Bienvenida, Doctora' }).waitFor()
      await context.setOffline(true)
      await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: 'Reportes' }).click()
      const alert = page.getByRole('alert').filter({ hasText: 'No fue posible cargar esta sección' })
      const shown = await alert.waitFor({ timeout: 10000 }).then(() => true, () => false)
      const text = shown ? await alert.innerText() : ''
      rec.check('sin conexión: módulo no descargado → aviso en el layout, sin trazas, menú disponible', shown && !/assets|TypeError|Hey developer/.test(text) && await page.getByRole('navigation', { name: 'Navegación principal' }).isVisible(), text.slice(0, 160))
      await context.setOffline(false)
      await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: 'Caja' }).click()
      const recovered = await page.getByRole('heading', { level: 1, name: 'Caja' }).waitFor({ timeout: 15000 }).then(() => true, () => false)
      rec.check('al reconectar, otra sección carga y el aviso desaparece', recovered && !(await alert.isVisible()))
      await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: 'Reportes' }).click()
      await page.getByRole('button', { name: 'Volver a cargar' }).click().catch(() => {})
      const reloaded = await page.getByRole('heading', { level: 1, name: 'Reportes' }).waitFor({ timeout: 20000 }).then(() => true, () => false)
      rec.check('«Volver a cargar» recupera la sección que falló', reloaded)
      // Datos: conexión perdida durante una consulta → error con reintento; al volver la conexión, «Reintentar» carga.
      await page.goto(`${BASE}/pacientes`); await page.getByRole('heading', { level: 1, name: 'Pacientes' }).waitFor()
      await context.setOffline(true)
      await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: 'Actividades' }).click()
      const offlineError = await page.getByRole('alert').first().waitFor({ timeout: 15000 }).then(() => true, () => false)
      await context.setOffline(false)
      const retry = page.getByRole('button', { name: 'Reintentar' }).first()
      if (await retry.isVisible().catch(() => false)) await retry.click()
      await settle(page, 1200)
      rec.check('consulta sin conexión → error visible; tras reconectar, «Reintentar» recupera los datos', offlineError && !(await page.getByRole('button', { name: 'Reintentar' }).first().isVisible().catch(() => false)))
      rec.check('casos de conexión: sin errores JS ni diálogos nativos', errors.length === 0, errors)
      await context.close()
    }

    // 2. Códigos HTTP: 500 con reintento, respuesta incompleta, 403 y 404 real.
    {
      const { context, page, errors } = await newPage(browser, 'doctora')
      let failures = 1
      await page.route(/\/api\/pacientes\?/, (route) => failures-- > 0 ? route.fulfill(json(500, { message: 'Error interno simulado' })) : route.continue())
      await page.goto(`${BASE}/pacientes`)
      const err500 = await page.getByRole('alert').first().waitFor({ timeout: 10000 }).then(() => true, () => false)
      const noEmpty = !(await page.getByText(/No hay pacientes|Sin pacientes/).isVisible().catch(() => false))
      await page.getByRole('button', { name: 'Reintentar' }).first().click()
      const list = await page.getByRole('link', { name: new RegExp(patientA.nombres.split(' ')[0]) }).first().waitFor({ timeout: 10000 }).then(() => true, () => false)
      rec.check('500 → error con «Reintentar» (no se presenta como lista vacía) y el reintento recupera la lista', err500 && noEmpty && list)
      await page.unroute(/\/api\/pacientes\?/)
      // Respuesta 200 incompleta: el esquema la rechaza y se muestra error, no datos parciales ni un fallo de la aplicación.
      await page.route(/\/api\/pacientes\?/, (route) => route.fulfill(json(200, { data: [{ id: 'incompleto' }], current_page: 1 })))
      await page.reload()
      const malformed = await page.getByRole('alert').first().waitFor({ timeout: 10000 }).then(() => true, () => false)
      rec.check('respuesta incompleta → error controlado, sin datos parciales', malformed && !(await page.getByText('incompleto').isVisible().catch(() => false)))
      await page.unroute(/\/api\/pacientes\?/)
      // 403 en una consulta → aviso de acceso no autorizado sin cerrar la sesión.
      await page.route(/\/api\/reportes\/dashboard/, (route) => route.fulfill(json(403, { message: 'No autorizado' })))
      await page.goto(`${BASE}/`)
      const forbidden = await page.getByRole('alert').filter({ hasText: 'Acceso no autorizado' }).waitFor({ timeout: 10000 }).then(() => true, () => false)
      rec.check('403 → aviso «Acceso no autorizado» y la sesión continúa', forbidden && await page.evaluate(() => sessionStorage.getItem('clinic.access_token') !== null))
      await page.unroute(/\/api\/reportes\/dashboard/)
      // 404 real del backend.
      await page.goto(`${BASE}/pacientes/00000000-0000-4000-8000-000000000000/historial`)
      rec.check('404 real → «Paciente no encontrado»', await page.getByRole('heading', { name: 'Paciente no encontrado' }).waitFor({ timeout: 10000 }).then(() => true, () => false))
      rec.check('códigos HTTP: sin errores JS ni diálogos nativos', errors.length === 0, errors)
      await context.close()
    }

    // 3. 401 en mitad de la sesión → /acceso con aviso; tras iniciar sesión vuelve a la misma ruta.
    {
      const { context, page, errors } = await newPage(browser, 'doctora', { auth: false })
      await login(page, 'doctora')
      await page.goto(`${BASE}/caja`); await page.getByRole('heading', { level: 1, name: 'Caja' }).waitFor()
      await page.route(/\/api\/agenda\?/, (route) => route.fulfill(json(401, { message: 'Unauthenticated.' })))
      await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: 'Agenda' }).click()
      await page.waitForURL(/\/acceso/, { timeout: 10000 }).catch(() => {})
      const expired = await page.getByText('Tu sesión expiró. Inicia sesión nuevamente.').isVisible().catch(() => false)
      rec.check('401 → /acceso con «Tu sesión expiró» y sin token', expired && await page.evaluate(() => sessionStorage.getItem('clinic.access_token') === null))
      await page.unroute(/\/api\/agenda\?/)
      await page.getByLabel('Usuario o cédula').fill('doctora')
      await page.getByLabel('Contraseña', { exact: true }).fill(process.env.QA_PASSWORD)
      await page.getByRole('button', { name: 'Iniciar sesión' }).click()
      const back = await page.waitForURL(/\/agenda$/, { timeout: 15000 }).then(() => true, () => false)
      rec.check('tras volver a iniciar sesión regresa a la ruta pedida (/agenda)', back)
      rec.check('401: sin errores JS ni diálogos nativos', errors.length === 0, errors)
      await context.close()
    }

    // 4. Lentitud: indicador de carga, y navegar a otro expediente durante una carga lenta no muestra datos del anterior.
    {
      const { context, page, errors } = await newPage(browser, 'doctora')
      const aborted = []
      page.on('requestfailed', (request) => { if (request.url().includes(`/pacientes/${patientA.id}`)) aborted.push(request.failure()?.errorText) })
      const spa = (path) => page.evaluate((target) => { window.history.pushState({}, '', target); window.dispatchEvent(new PopStateEvent('popstate', { state: {} })) }, path)
      // Navegación dentro del mismo documento para que los fragmentos del expediente ya estén descargados
      // (con una recarga, la transición nunca llegaría a renderizar el expediente A).
      await page.goto(`${BASE}/`); await page.getByRole('heading', { name: 'Bienvenida, Doctora' }).waitFor()
      await spa(`/pacientes/${patientB.id}/historial`); await page.getByRole('heading', { name: 'Historial clínico' }).waitFor()
      await spa('/'); await page.getByRole('heading', { name: 'Bienvenida, Doctora' }).waitFor()
      const cdp = await context.newCDPSession(page)
      await cdp.send('Network.enable')
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 2500, downloadThroughput: -1, uploadThroughput: -1 })
      await spa(`/pacientes/${patientA.id}/historial`)
      const loading = await page.getByRole('status').first().waitFor({ timeout: 3000 }).then(() => true, () => false)
      await page.waitForTimeout(600)
      await page.evaluate((path) => { window.history.pushState({}, '', path); window.dispatchEvent(new PopStateEvent('popstate', { state: {} })) }, `/pacientes/${patientB.id}/historial`)
      await page.getByRole('heading', { level: 1, name: patientB.nombres }).waitFor({ timeout: 20000 })
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
      await page.waitForTimeout(3000)
      const h1 = await page.locator('main h1').first().innerText()
      rec.check('carga lenta → indicador de carga visible', loading)
      rec.check('navegar durante una carga lenta: se ve el expediente nuevo y no el anterior', patientA.nombres !== patientB.nombres && h1.includes(patientB.nombres) && !h1.includes(patientA.nombres), h1)
      rec.check('la petición abandonada del expediente anterior se cancela', aborted.length > 0, aborted)
      await page.unrouteAll({ behavior: 'ignoreErrors' })
      rec.check('lentitud: sin errores JS', errors.length === 0, errors)
      await context.close()
    }

    // 5. Doble clic al guardar: una sola petición (respuesta 422 simulada con retraso para no crear datos).
    {
      const { context, page, errors } = await newPage(browser, 'doctora')
      let posts = 0
      await page.route(/\/api\/pacientes$/, async (route) => {
        if (route.request().method() !== 'POST') return route.continue()
        posts++
        await new Promise((resolve) => setTimeout(resolve, 1200))
        return route.fulfill(json(422, { message: 'Los datos no son válidos.', errors: { cedula: ['La cédula ya está registrada.'] } }))
      })
      await page.goto(`${BASE}/pacientes`)
      await page.getByRole('button', { name: 'Registrar paciente', exact: true }).click()
      const dialog = page.getByRole('dialog', { name: 'Registrar paciente' })
      await dialog.getByLabel('Nombres').fill(`Doble Clic ${sfx}`)
      await dialog.getByLabel('Cédula').fill('0102030405')
      await dialog.getByRole('button', { name: 'Guardar paciente' }).dblclick()
      await page.waitForTimeout(2500)
      rec.check('doble clic al guardar → una sola petición POST', posts === 1, { posts })
      rec.check('422 → error junto al campo y el formulario sigue abierto con los datos', await dialog.getByText('La cédula ya está registrada.').isVisible().catch(() => false) && (await dialog.getByLabel('Nombres').inputValue()) === `Doble Clic ${sfx}`)
      rec.check('doble clic: sin errores JS', errors.length === 0, errors)
      await context.close()
    }

    // 6. Sesiones consecutivas en la misma pestaña: nada de la sesión anterior y todas las peticiones con el token nuevo.
    {
      const { context, page, errors } = await newPage(browser, 'doctora', { auth: false })
      await login(page, 'doctora')
      const doctoraToken = await page.evaluate(() => sessionStorage.getItem('clinic.access_token'))
      await page.goto(`${BASE}/pacientes/${patientA.id}/diagnosticos`); await settle(page, 800)
      await page.goto(`${BASE}/pacientes`); await settle(page, 400)
      await page.getByLabel('Buscar pacientes').fill(patientA.codigo_paciente); await settle(page, 800)
      await page.keyboard.press('Control+k'); await page.keyboard.type(patientA.nombres.slice(0, 4)); await settle(page, 800); await page.keyboard.press('Escape')
      await page.locator('button[aria-haspopup="menu"]').first().click()
      await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click()
      await page.waitForFunction(() => sessionStorage.getItem('clinic.access_token') === null, null, { timeout: 10000 })
      const tokens = []
      page.on('request', (request) => { if (request.url().startsWith(API) && request.method() !== 'OPTIONS') tokens.push(request.headers().authorization ?? '') })
      await login(page, 'asistente')
      const assistantToken = await page.evaluate(() => sessionStorage.getItem('clinic.access_token'))
      await page.goto(`${BASE}/pacientes`); await settle(page, 800)
      const search = await page.getByLabel('Buscar pacientes').inputValue()
      await page.keyboard.press('Control+k')
      const paletteInput = await page.getByRole('combobox', { name: 'Buscar pacientes, módulos o acciones' }).inputValue().catch(() => '?')
      await page.keyboard.press('Escape')
      await page.goBack(); await settle(page, 800)
      await page.goBack(); await settle(page, 800)
      const text = await page.locator('body').innerText()
      rec.check('cambio de usuario: búsquedas y buscador global vacíos', search === '' && paletteInput === '', { search, paletteInput })
      rec.check('cambio de usuario: «Atrás» no muestra diagnósticos de la sesión anterior', !/Odontograma|Diagnósticos y tratamientos/.test(text) || /Acceso no autorizado|No tienes permiso/.test(text))
      rec.check('cambio de usuario: todas las peticiones posteriores usan el token nuevo', tokens.length > 0 && tokens.every((value) => value === '' || value === `Bearer ${assistantToken}`) && !tokens.includes(`Bearer ${doctoraToken}`), { peticiones: tokens.length })
      rec.check('sesiones consecutivas: sin errores JS', errors.length === 0, errors)
      await context.close()
    }

    // 7. Concurrencia real: la sesión B tiene la semana cargada; la sesión A (API) ocupa una franja; B intenta la misma
    //    franja desde la interfaz → el backend la rechaza y el formulario lo explica sin crear nada.
    {
      const target = new Date(); target.setDate(target.getDate() + 35)
      const fecha = dayKey(target)
      const weekday = new Intl.DateTimeFormat('es-ES', { weekday: 'long' }).format(target)
      const month = new Intl.DateTimeFormat('es-ES', { month: 'long' }).format(target)
      const { context, page, errors } = await newPage(browser, 'doctora')
      await page.goto(`${BASE}/agenda`)
      await page.getByRole('group', { name: 'Vista de la agenda' }).getByRole('button', { name: 'Semana', exact: true }).click()
      for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Semana siguiente' }).click()
      await settle(page, 1000)
      const first = await api('POST', '/agenda/personal', { fecha, hora_inicio: '10:00', hora_fin: '11:00', descripcion: `Concurrencia A ${sfx}` }, doctorToken)
      await page.getByRole('button', { name: new RegExp(`Agendar el ${weekday} ${target.getDate()} de ${month} de ${target.getFullYear()}`) }).click()
      await page.getByRole('form', { name: 'Agendar cita médica' }).getByRole('button', { name: 'Actividad personal' }).click()
      const personal = page.getByRole('form', { name: 'Agendar actividad personal' })
      await personal.getByLabel('Hora de inicio').fill('10:30')
      await personal.getByLabel('Hora de fin').fill('11:30')
      await personal.getByLabel('Descripción').fill(`Concurrencia B ${sfx}`)
      const response = page.waitForResponse((r) => r.url().includes('/api/agenda/personal') && r.request().method() === 'POST', { timeout: 15000 })
      await personal.getByRole('button', { name: 'Guardar actividad' }).click()
      const status = (await response).status()
      await settle(page, 600)
      const alertText = await page.getByRole('alert').allInnerTexts()
      const month40 = `/agenda?mes=${target.getMonth() + 1}&anio=${target.getFullYear()}`
      const rows = ((await api('GET', month40, null, doctorToken)).data?.data ?? []).filter((entry) => JSON.stringify(entry).includes(sfx))
      rec.check('concurrencia: la franja ocupada por otra sesión se rechaza (409) y se explica en el formulario', [200, 201].includes(first.status) && status === 409 && alertText.some((text) => text.trim().length > 0) && await personal.isVisible(), { primero: first.status, segundo: status, aviso: alertText.join(' | ').slice(0, 160) })
      rec.check('concurrencia: no se creó el registro rechazado', rows.length === 1 && JSON.stringify(rows[0]).includes(`Concurrencia A ${sfx}`), rows.length)
      rec.check('concurrencia: sin errores JS', errors.length === 0, errors)
      await context.close()
    }
  } finally {
    // Limpieza: elimina por API los registros ficticios de este guion (sufijo único) en los meses usados.
    const months = [0, 35].map((offset) => { const d = new Date(); d.setDate(d.getDate() + offset); return `/agenda?mes=${d.getMonth() + 1}&anio=${d.getFullYear()}` })
    const ours = async () => (await Promise.all(months.map(async (path) => (await api('GET', path, null, doctorToken)).data?.data ?? []))).flat().filter((entry) => JSON.stringify(entry).includes(sfx))
    for (const entry of await ours()) await api('DELETE', `/agenda/${entry.id}`, null, doctorToken)
    rec.check('limpieza: no quedan registros ficticios de este guion', (await ours()).length === 0)
    await browser.close()
  }
  rec.save()
}

main().catch((error) => { console.error(error); process.exit(1) })
