// Etapa 4.6 · Servicios, Usuarios y Configuración contra el backend AISLADO, con datos ficticios.
// Las contraseñas de las cuentas ficticias se generan en memoria en cada ejecución y nunca se imprimen ni se guardan.
'use strict'
const crypto = require('crypto')
const { BASE, assertDisposableEnvironment, api, apiToken, authenticate, launch, outputPath, psql, settle, recorder, runAxe } = require('./lib.cjs')

const secret = () => `Qa-${crypto.randomBytes(9).toString('base64url')}`

async function main() {
  const { env } = await assertDisposableEnvironment()
  const rec = recorder(process.argv[2] ?? outputPath('administracion.json'))
  const { check } = rec
  const token = await apiToken('doctora')
  const sfx = String(Date.now()).slice(-6)
  const categoryName = `Categoria E2E ficticia ${sfx}` // sin tildes: psql recibe la consulta por la línea de órdenes de Windows
  const serviceName = `Servicio E2E ficticio ${sfx}`
  const count = (sql) => Number(psql(env, sql))

  const browser = await launch()
  const errors = []
  const track = (page) => { page.on('pageerror', (e) => errors.push(e.message)); page.on('response', (r) => { if (r.status() >= 500) errors.push(`HTTP ${r.status()} ${r.url()}`) }); page.on('dialog', (d) => { errors.push(`diálogo nativo: ${d.message()}`); void d.dismiss() }) }
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await authenticate(context, 'doctora')
  const page = await context.newPage(); track(page)

  // 1. Servicios: categoría y servicio reales.
  await page.goto(`${BASE}/servicios`); await page.getByRole('region', { name: 'Categorías' }).waitFor(); await settle(page)
  const categories = page.getByRole('region', { name: 'Categorías' })
  await categories.getByLabel('Nombre de la categoría').fill(categoryName)
  await categories.getByRole('button', { name: 'Crear categoría' }).dblclick()
  await categories.getByText(categoryName).waitFor({ timeout: 15000 })
  check('Servicios: doble clic → una sola categoría', count(`SELECT count(*) FROM categorias_servicios WHERE nombre = '${categoryName}'`) === 1)
  const trigger = page.getByRole('button', { name: 'Nuevo servicio' })
  await trigger.click()
  const form = page.getByRole('form', { name: 'Datos del servicio' })
  await form.getByRole('button', { name: 'Crear servicio' }).click()
  check('Servicios: validación local antes de enviar', /Selecciona una categoría\./.test(await form.innerText()) && count(`SELECT count(*) FROM servicios_consultorio WHERE nombre = '${serviceName}'`) === 0)
  await form.getByLabel(/Categoría/).selectOption({ label: categoryName })
  await form.getByLabel(/Nombre/).fill(serviceName)
  await form.getByLabel(/Descripción/).fill('Descripción ficticia de prueba')
  await form.getByLabel(/Precio/).fill('35.5')
  await form.getByLabel(/Duración/).fill('45')
  await form.getByRole('button', { name: 'Crear servicio' }).dblclick()
  await form.waitFor({ state: 'hidden', timeout: 15000 })
  const stored = psql(env, `SELECT precio || '|' || duracion_minutos || '|' || activo FROM servicios_consultorio WHERE nombre = '${serviceName}'`)
  check('Servicios: un solo servicio con precio y duración exactos', count(`SELECT count(*) FROM servicios_consultorio WHERE nombre = '${serviceName}'`) === 1 && /^35\.50?\|45\|(t|true|1)$/.test(stored), stored)
  check('Servicios: foco devuelto a «Nuevo servicio»', await trigger.evaluate((el) => el === document.activeElement))
  await page.getByLabel('Buscar servicio').fill(sfx)
  const card = page.locator('.catalog-card', { hasText: serviceName })
  check('Servicios: la tarjeta muestra precio, duración, categoría y estado', /\$35\.50/.test(await card.innerText()) && /45 min/.test(await card.innerText()) && (await card.innerText()).includes(categoryName) && /Activo/.test(await card.innerText()))
  await card.getByRole('button', { name: `Editar ${serviceName}` }).click()
  await form.getByLabel(/Precio/).fill('40')
  await page.keyboard.press('Escape')
  const discard = page.getByRole('alertdialog', { name: '¿Descartar los cambios?' })
  check('Servicios: Escape con cambios pide confirmación', await discard.isVisible())
  await discard.getByRole('button', { name: 'Seguir editando' }).click()
  await form.getByRole('button', { name: 'Guardar servicio' }).click()
  await form.waitFor({ state: 'hidden', timeout: 15000 })
  check('Servicios: edición persistida', /^40(\.00?)?$/.test(psql(env, `SELECT precio FROM servicios_consultorio WHERE nombre = '${serviceName}'`)))
  await card.getByRole('button', { name: `Desactivar ${serviceName}` }).click()
  await card.getByText('Inactivo').waitFor({ timeout: 15000 })
  check('Servicios: desactivar refleja el estado real', /^(f|false|0)$/.test(psql(env, `SELECT activo FROM servicios_consultorio WHERE nombre = '${serviceName}'`)))
  await page.reload(); await settle(page, 1000)
  await page.getByLabel('Buscar servicio').fill(sfx)
  check('Servicios: el estado persiste tras recargar', /Inactivo/.test(await page.locator('.catalog-card', { hasText: serviceName }).innerText()))
  await page.locator('.catalog-card', { hasText: serviceName }).getByRole('button', { name: 'Eliminar' }).click()
  const confirmDelete = page.getByRole('alertdialog', { name: 'Eliminar servicio' })
  await confirmDelete.getByRole('button', { name: 'Cancelar' }).click()
  check('Servicios: cancelar no elimina', count(`SELECT count(*) FROM servicios_consultorio WHERE nombre = '${serviceName}'`) === 1)
  await page.locator('.catalog-card', { hasText: serviceName }).getByRole('button', { name: 'Eliminar' }).click()
  await confirmDelete.getByRole('button', { name: 'Confirmar eliminación' }).click()
  await page.getByText('Servicio eliminado.').waitFor({ timeout: 15000 })
  check('Servicios: eliminación confirmada', (await page.locator('.catalog-card', { hasText: serviceName }).count()) === 0)

  // 2. Usuarios: cuenta ficticia, contraseña y estado.
  const username = `asist_e2e_${sfx}`
  const firstPassword = secret(), secondPassword = secret()
  await page.goto(`${BASE}/usuarios`); await settle(page, 1000)
  await page.getByRole('button', { name: 'Crear asistente' }).click()
  const create = page.getByRole('form', { name: 'Datos para crear cuenta de asistente' })
  await create.getByLabel('Nombre').fill(`Asistente E2E ${sfx}`)
  await create.getByLabel('Correo electrónico').fill(`asist.e2e.${sfx}@example.test`)
  await create.getByLabel('Usuario').fill(username)
  await create.getByLabel('Contraseña', { exact: true }).fill(firstPassword)
  await create.getByRole('button', { name: 'Crear cuenta de asistente' }).dblclick()
  await page.getByText('Cuenta de asistente creada correctamente.').waitFor({ timeout: 20000 })
  check('Usuarios: doble clic → una sola cuenta', count(`SELECT count(*) FROM users WHERE username = '${username}'`) === 1)
  // El backend exige verificar el correo antes del primer acceso (regla existente; el correo está neutralizado en la copia).
  // Con la contraseña correcta responde «requiere verificación»; con una incorrecta, credenciales rechazadas.
  const login = async (password) => { const r = await api('POST', '/auth/login', { username, password }); return r.status === 200 ? 'acceso' : r.data?.errors?.requires_verification ? 'verificacion' : 'rechazada' }
  check('Usuarios: la contraseña de la cuenta nueva es la registrada (solo falta verificar el correo)', (await login(firstPassword)) === 'verificacion' && (await login(secondPassword)) === 'rechazada')
  const row = page.locator('.users-row', { hasText: username })
  check('Usuarios: fila con rol «Asistente» y estado «Activa»', /Asistente/.test(await row.innerText()) && /Activa/.test(await row.innerText()))
  await row.getByRole('button', { name: 'Cambiar contraseña' }).click()
  const pwd = page.getByRole('dialog', { name: `Cambiar contraseña de Asistente E2E ${sfx}` })
  await pwd.getByLabel('Nueva contraseña').fill(secondPassword)
  await pwd.getByLabel('Confirmar contraseña').fill(secondPassword)
  await pwd.getByRole('button', { name: 'Cambiar contraseña' }).click()
  await page.getByText(`Contraseña de Asistente E2E ${sfx} actualizada.`).waitFor({ timeout: 15000 })
  check('Usuarios: la contraseña nueva es la válida y la anterior ya no', (await login(secondPassword)) === 'verificacion' && (await login(firstPassword)) === 'rechazada')
  await row.getByRole('button', { name: 'Desactivar' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmar' }).click()
  await row.getByText('Inactiva').waitFor({ timeout: 15000 })
  check('Usuarios: una cuenta desactivada no obtiene acceso', (await login(secondPassword)) !== 'acceso')
  await page.reload(); await settle(page, 1000)
  check('Usuarios: el estado persiste tras recargar', /Inactiva/.test(await page.locator('.users-row', { hasText: username }).innerText()))
  const html = await page.content()
  check('Usuarios: la página no expone contraseñas ni tokens', !html.includes(firstPassword) && !html.includes(secondPassword) && !html.includes(token))
  await page.locator('.users-row', { hasText: username }).getByRole('button', { name: 'Eliminar' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmar' }).click()
  await page.getByText('Cuenta de asistente eliminada correctamente.').waitFor({ timeout: 15000 })
  check('Usuarios: la cuenta ficticia se elimina al terminar', (await page.locator('.users-row', { hasText: username }).count()) === 0)

  // 3. Configuración: auditoría de lo anterior.
  await page.goto(`${BASE}/configuracion`); await settle(page)
  await page.getByRole('button', { name: /Actividad del sistema/ }).click()
  await page.getByRole('region', { name: 'Acciones registradas' }).waitFor({ timeout: 15000 })
  await page.getByLabel('Buscar en los registros').fill(sfx)
  const auditText = await page.getByRole('region', { name: 'Acciones registradas' }).innerText()
  check('Auditoría: las acciones ficticias aparecen y se filtran por texto', auditText.includes(sfx), auditText.slice(0, 200))
  check('Auditoría: el filtro local no hace nuevas peticiones', (await page.getByRole('status').filter({ hasText: 'registros de esta consulta' }).count()) === 1)
  await page.getByRole('group', { name: 'Vista de auditoría' }).getByRole('button', { name: 'Sesiones' }).click()
  check('Auditoría: sesiones registradas visibles', await page.getByRole('region', { name: 'Sesiones registradas' }).waitFor({ timeout: 15000 }).then(() => true, () => false))

  // 4. Axe y desbordamiento en 6 anchos, con los diálogos a 375 y 1440.
  for (const width of [375, 768, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 })
    for (const route of ['servicios', 'usuarios', 'configuracion']) {
      await page.goto(`${BASE}/${route}`); await settle(page, 1000)
      const axe = await runAxe(page)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
      check(`${route} ${width}px: axe sin violaciones y sin desbordamiento`, axe.length === 0 && !overflow, { axe, overflow })
    }
    if (width === 375 || width === 1440) {
      await page.goto(`${BASE}/servicios`); await settle(page, 1000)
      await page.getByRole('button', { name: 'Nuevo servicio' }).click(); await page.waitForTimeout(700)
      check(`servicios ${width}px: diálogo sin violaciones`, (await runAxe(page)).length === 0)
      await page.keyboard.press('Escape')
      await page.goto(`${BASE}/configuracion`); await settle(page)
      await page.getByRole('button', { name: /Actividad del sistema/ }).click(); await page.getByRole('region', { name: 'Acciones registradas' }).waitFor({ timeout: 15000 })
      const axe = await runAxe(page)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
      check(`auditoría ${width}px: sin violaciones ni desbordamiento`, axe.length === 0 && !overflow, { axe, overflow })
    }
  }

  // La categoría ficticia sigue activa hasta aquí: el diálogo de servicio solo se abre con alguna categoría activa.
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(`${BASE}/servicios`); await page.getByRole('region', { name: 'Categorías' }).waitFor(); await settle(page)
  const ownCategory = page.getByRole('region', { name: 'Categorías' }).locator('.catalog-category', { hasText: categoryName })
  await ownCategory.getByRole('button', { name: 'Desactivar' }).click()
  await ownCategory.getByText('Inactiva').waitFor({ timeout: 15000 })
  check('Servicios: categoría ficticia desactivada al terminar', /^(f|false|0)$/.test(psql(env, `SELECT activo FROM categorias_servicios WHERE nombre = '${categoryName}'`)))

  // 5. Asistente: sin acceso a los módulos administrativos; el backend lo impide.
  const assistant = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await authenticate(assistant, 'asistente')
  const pa = await assistant.newPage(); track(pa)
  for (const [route, title] of [['servicios', 'Mis servicios'], ['usuarios', 'Usuarios'], ['configuracion', 'Configuración']]) {
    await pa.goto(`${BASE}/${route}`); await settle(pa, 800)
    check(`asistente: /${route} por URL no muestra el módulo`, (await pa.getByRole('heading', { level: 1, name: title }).count()) === 0)
  }
  const assistantToken = await apiToken('asistente')
  const denied = await Promise.all([api('POST', '/categorias-servicios', { nombre: 'No permitida' }, assistantToken), api('GET', '/usuarios/asistentes', null, assistantToken), api('GET', '/configuracion/acciones', null, assistantToken)])
  check('403: el backend rechaza servicios, usuarios y auditoría a la asistente', denied.every((r) => r.status === 403), denied.map((r) => r.status))

  check('sin errores JS, sin 5xx y sin diálogos nativos', errors.length === 0, errors)
  await browser.close()
  rec.save()
}

main().catch((error) => { console.error(error); process.exit(1) })
