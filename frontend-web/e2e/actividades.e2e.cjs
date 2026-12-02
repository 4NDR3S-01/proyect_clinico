// Etapa 4.4 · Flujos reales de Actividades contra el backend AISLADO (datos ficticios), con el indicador del Dashboard.
// Uso: npm run e2e:actividades -- [archivoResultado.json]
const { BASE, assertDisposableEnvironment, api, apiToken, authenticate, launch, outputPath, psql, settle, recorder } = require('./lib.cjs')

async function main() {
  const { env } = await assertDisposableEnvironment()
  const rec = recorder(process.argv[2] ?? outputPath('actividades.json'))
  const { check } = rec
  const sfx = String(Date.now()).slice(-6)
  const name = `Control ficticio ${sfx}`
  const rows = (text) => Number(psql(env, `SELECT count(*) FROM actividades WHERE actividad = '${text.replace(/'/g, "''")}'`))
  const price = (text) => psql(env, `SELECT precio FROM actividades WHERE actividad = '${text.replace(/'/g, "''")}' LIMIT 1`)
  const browser = await launch()
  const errors = []
  const track = (page) => { page.on('pageerror', (e) => errors.push(e.message)); page.on('response', (r) => { if (r.status() >= 500) errors.push(`HTTP ${r.status()} ${r.url()}`) }); page.on('dialog', (d) => { errors.push(`diálogo nativo: ${d.message()}`); void d.dismiss() }) }
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await authenticate(context, 'doctora')
  const page = await context.newPage(); track(page)
  const metric = async () => {
    await page.goto(`${BASE}/`)
    const card = page.locator('section.dashboard-metric[aria-label="Actividades"]')
    await card.locator('.dashboard-metric-value, strong').first().waitFor().catch(() => {})
    await settle(page, 700)
    return Number((await card.innerText()).replace('Actividades', '').match(/\d+/)?.[0])
  }
  const before = await metric()
  check('dashboard: indicador de Actividades disponible', Number.isFinite(before), before)

  // 1. Registro con el selector por nombre (código real confirmado) y doble clic.
  await page.goto(`${BASE}/actividades`); await page.getByRole('heading', { level: 1, name: 'Actividades' }).waitFor(); await settle(page)
  await page.getByRole('button', { name: 'Registrar actividad' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Registrar actividad' })
  check('animación de apertura conservada (data-activities-dialog)', (await dialog.locator('[data-activities-dialog]').count()) === 1)
  await dialog.getByLabel('Código de paciente').fill('999999')
  await dialog.getByRole('button', { name: 'Buscar paciente' }).click()
  await dialog.getByRole('alert').waitFor()
  check('código inexistente: error real del backend junto al campo', /no encontrado|no existe/i.test(await dialog.getByRole('alert').innerText()), await dialog.getByRole('alert').innerText())
  await dialog.getByLabel('Código de paciente').fill('')
  await dialog.getByRole('combobox', { name: 'Buscar por nombre o cédula' }).fill('Lucía')
  const option = dialog.getByRole('option', { name: /Lucía Ficticia Mora/ })
  await option.waitFor()
  await option.click()
  await dialog.getByText('Paciente confirmado').waitFor()
  const code = await dialog.getByLabel('Código de paciente').inputValue()
  check('selector por nombre: completa y confirma el código real', /^\d+$/.test(code) && (await dialog.getByText(`Código: ${code}`).isVisible()), code)
  await dialog.getByRole('textbox', { name: 'Actividad', exact: true }).fill(name)
  await dialog.getByLabel('Precio (USD)').fill('12.50')
  await dialog.getByRole('button', { name: 'Registrar actividad' }).dblclick()
  await page.getByText('Actividad registrada correctamente.').waitFor({ timeout: 15000 })
  await settle(page)
  check('doble clic → una sola actividad', rows(name) === 1, rows(name))
  check('la actividad nueva aparece en el listado', await page.getByRole('region', { name: 'Lista de actividades' }).getByText(name).isVisible())
  check('animación de cierre conservada (diálogo retirado tras la transición)', (await page.getByRole('dialog').count()) === 0)

  // 2. Filtros: código, cambios sin aplicar, día y limpieza.
  await page.getByLabel('Código de paciente para filtrar').fill(code)
  check('filtros: «Cambios sin aplicar» antes de aplicar', await page.getByText('Cambios sin aplicar').isVisible())
  await Promise.all([page.waitForResponse((r) => r.url().includes('codigo_paciente=')), page.getByRole('button', { name: 'Aplicar filtros' }).click()]); await settle(page)
  const listed = await page.locator('.activities-patient-meta').allInnerTexts()
  check('filtros: solo actividades del código filtrado', listed.length > 0 && listed.every((text) => text === `Código: ${code}`), listed)
  await page.getByRole('button', { name: 'Día', exact: true }).click()
  await Promise.all([page.waitForResponse((r) => r.url().includes('/api/actividades?fecha=')), page.getByRole('button', { name: 'Aplicar filtros' }).click()])
  check('filtros: período Día incluye la actividad de hoy', await page.getByRole('region', { name: 'Lista de actividades' }).getByText(name).waitFor({ timeout: 10000 }).then(() => true, () => false))
  await page.getByRole('button', { name: 'Limpiar filtros' }).click(); await settle(page)
  check('filtros: limpiar vuelve al mes actual', (await page.getByRole('button', { name: 'Mes', exact: true }).getAttribute('aria-pressed')) === 'true')
  const after = await metric()
  check('dashboard: el indicador sube tras registrar (+1)', after === before + 1, { before, after })

  // 3. Edición desde el menú de acciones.
  await page.goto(`${BASE}/actividades`); await settle(page)
  const row = page.locator('.activities-row', { hasText: name })
  await row.getByRole('button', { name: /Opciones de actividad/ }).click()
  await page.getByRole('menuitem', { name: 'Editar' }).click()
  const edit = page.getByRole('dialog', { name: 'Editar actividad' })
  await edit.getByLabel('Precio (USD)').fill('18.75')
  await edit.getByRole('button', { name: 'Guardar cambios' }).click()
  await page.getByText('Actividad actualizada correctamente.').waitFor({ timeout: 15000 }); await settle(page)
  check('edición: precio actualizado en la base y en la fila', Number(price(name)) === 18.75 && /\$18\.75/.test(await row.innerText()), price(name))

  // 4. Eliminación: cancelar no borra; confirmar sí.
  await row.getByRole('button', { name: /Opciones de actividad/ }).click()
  await page.getByRole('menuitem', { name: 'Eliminar' }).click()
  await page.getByRole('dialog', { name: 'Eliminar actividad' }).getByRole('button', { name: 'Cancelar' }).click()
  await settle(page, 500)
  check('eliminar: cancelar conserva la actividad', rows(name) === 1)
  await row.getByRole('button', { name: /Opciones de actividad/ }).click()
  await page.getByRole('menuitem', { name: 'Eliminar' }).click()
  await page.getByRole('dialog', { name: 'Eliminar actividad' }).getByRole('button', { name: 'Confirmar eliminación' }).click()
  await page.getByText('Actividad eliminada correctamente.').waitFor({ timeout: 15000 }); await settle(page)
  check('eliminar: confirmada en la base y retirada del listado', rows(name) === 0 && (await row.count()) === 0)
  check('dashboard: el indicador vuelve al valor inicial', (await metric()) === before)

  // 5. Fallo de conexión.
  await page.route('**/api/actividades?**', (route) => route.abort('internetdisconnected'))
  await page.goto(`${BASE}/actividades`); await settle(page, 800)
  check('conexión: error con «Reintentar»', await page.getByRole('button', { name: 'Reintentar' }).first().isVisible())
  await page.unroute('**/api/actividades?**')
  await page.getByRole('button', { name: 'Reintentar' }).first().click(); await settle(page)
  // Independiente de la fecha: el período actual puede no tener actividades (estado vacío) y eso también es una recuperación.
  const recovered = await page.getByRole('region', { name: 'Lista de actividades' }).or(page.getByText('Sin actividades en esta vista.')).first().waitFor({ timeout: 10000 }).then(() => true, () => false)
  check('conexión: «Reintentar» recupera el listado (o su estado vacío)', recovered && (await page.getByRole('button', { name: 'Reintentar' }).count()) === 0)
  await context.close()

  // 6. Asistente: lectura, sin acciones; 403 del backend; URL directa de Caja bloqueada.
  const assistant = await browser.newContext({ viewport: { width: 375, height: 812 } })
  await authenticate(assistant, 'asistente')
  const pa = await assistant.newPage(); track(pa)
  await pa.goto(`${BASE}/actividades`); await pa.getByRole('heading', { level: 1, name: 'Actividades' }).waitFor(); await settle(pa)
  check('asistente: consulta sin registrar ni menús de acción', (await pa.getByRole('button', { name: 'Registrar actividad' }).count()) === 0 && (await pa.getByRole('button', { name: /Opciones de actividad/ }).count()) === 0)
  check('asistente 375 px: sin desbordamiento horizontal', await pa.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  const forbidden = await api('POST', '/actividades', { codigo_paciente: code, fecha: '2026-11-30', actividad: 'No permitido', precio: 1 }, await apiToken('asistente'))
  check('403: el backend rechaza el registro de la asistente', forbidden.status === 403, forbidden.status)
  await pa.goto(`${BASE}/caja`); await settle(pa)
  check('asistente: /caja por URL directa no muestra Caja', !(await pa.getByRole('heading', { level: 1, name: 'Caja' }).isVisible().catch(() => false)))
  await assistant.close()

  await browser.close()
  check('sin errores JS, sin 5xx y sin diálogos nativos', errors.length === 0, errors)
  rec.save()
}

main().catch((error) => { console.error(error); process.exit(1) })
