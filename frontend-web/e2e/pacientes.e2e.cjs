// Etapa 4.2 · Flujos reales de Pacientes y expediente contra el backend AISLADO (datos ficticios).
// Uso: npm run e2e:pacientes -- [archivoResultado.json]
const { BASE, API, assertDisposableEnvironment, api, apiToken, authenticate, launch, login, outputPath, settle, recorder } = require('./lib.cjs')

async function main() {
  await assertDisposableEnvironment()
  const rec = recorder(process.argv[2] ?? outputPath('pacientes.json'))
  const { check } = rec
  const token = await apiToken('doctora')
  const browser = await launch()
  const errors = []
  const track = (page) => { page.on('pageerror', (e) => errors.push(e.message)); page.on('response', (r) => { if (r.status() >= 500) errors.push(`HTTP ${r.status()} ${r.url()}`) }) }
  const sfx = String(Date.now()).slice(-6)

  // 1. Inicio de sesión real de ambos roles.
  for (const role of ['doctora', 'asistente']) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await context.newPage(); track(page)
    await login(page, role)
    await page.goto(`${BASE}/pacientes`); await settle(page)
    check(`login ${role} y acceso a Pacientes`, await page.getByRole('heading', { level: 1, name: 'Pacientes' }).isVisible())
    if (role === 'asistente') {
      await page.goto(`${BASE}/caja`); await settle(page)
      check('asistente: /caja por URL directa no muestra Caja', !(await page.getByRole('heading', { level: 1, name: 'Caja' }).isVisible().catch(() => false)))
    }
    await context.close()
  }

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await authenticate(context, 'doctora')
  const page = await context.newPage(); track(page)

  // 2. Indicador del Dashboard antes de registrar.
  const metric = async () => { await page.goto(`${BASE}/`); await page.locator('section.dashboard-metric[aria-label="Pacientes registrados"]').waitFor(); await settle(page, 600); const text = await page.locator('section.dashboard-metric[aria-label="Pacientes registrados"]').innerText(); return Number(text.replace('Pacientes registrados', '').match(/\d+/)?.[0]) }
  const before = await metric()

  // 3. Búsqueda, atajo «/», estado vacío y limpieza.
  await page.goto(`${BASE}/pacientes`); await settle(page)
  const search = page.getByRole('searchbox', { name: 'Buscar pacientes' })
  await page.locator('body').click({ position: { x: 5, y: 300 } })
  await page.keyboard.press('/')
  check('atajo «/» enfoca el buscador', await search.evaluate((el) => el === document.activeElement))
  const until = (fn, timeout = 10000) => page.waitForFunction(fn, null, { timeout }).then(() => true, () => false)
  await search.fill('0900000011')
  check('búsqueda por cédula devuelve 1 resultado', await until(() => { const rows = document.querySelectorAll('.patients-row'); return rows.length === 1 && rows[0].textContent.includes('Lucía Ficticia Mora') }))
  await search.fill('002')
  check('búsqueda por código incluye 002', await until(() => document.querySelector('.patients-list')?.textContent.includes('Código: 002') ?? false))
  await search.fill('zzz sin coincidencia')
  check('búsqueda sin coincidencias muestra estado vacío', await page.getByText('Ningún paciente coincide con la búsqueda.').waitFor({ timeout: 10000 }).then(() => true, () => false))
  await page.getByRole('button', { name: 'Limpiar búsqueda' }).click()
  await page.locator('.patients-row').first().waitFor({ timeout: 10000 })
  check('«Limpiar búsqueda» vacía el buscador y lo enfoca', (await search.inputValue()) === '' && await search.evaluate((el) => el === document.activeElement))

  // 4. Paginación y filtro de datos incompletos.
  const { data: firstPage } = await api('GET', '/pacientes', null, token)
  check('página 1 muestra el rango del servidor', await page.getByText(`Mostrando 1–${firstPage.data.length} de ${firstPage.total}`).isVisible())
  if (firstPage.last_page > 1) {
    await page.getByRole('button', { name: 'Siguiente' }).click()
    check('«Siguiente» carga la página 2', await page.getByText(`Página 2 de ${firstPage.last_page}`).waitFor({ timeout: 10000 }).then(() => true, () => false))
    await page.getByRole('button', { name: 'Anterior' }).click()
    check('«Anterior» vuelve a la página 1', await page.getByText(`Página 1 de ${firstPage.last_page}`).waitFor({ timeout: 10000 }).then(() => true, () => false))
    await settle(page)
  }
  const incompleteExpected = firstPage.data.filter((p) => !p.telefono || !p.direccion || !p.fecha_nacimiento).length
  await page.getByRole('button', { name: /Datos incompletos/ }).click(); await settle(page)
  check('filtro «Datos incompletos» muestra solo esos pacientes', await page.locator('.patients-row').count() === incompleteExpected && await page.locator('.patients-row .patients-flag').count() === incompleteExpected, { incompleteExpected })
  await page.getByRole('button', { name: /^Todos/ }).click(); await settle(page)

  // 5. Registro: validación local, 422 real, borrador, envío doble y foco.
  const trigger = page.getByRole('button', { name: 'Registrar paciente', exact: true })
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: 'Registrar paciente' })
  await dialog.getByRole('button', { name: 'Guardar paciente' }).click()
  check('validación local: nombres y cédula obligatorios', await dialog.getByText('Los nombres son obligatorios.').isVisible() && await dialog.getByText('La cédula es obligatoria.').isVisible())
  check('foco en el primer campo con error', await dialog.getByLabel('Nombres').evaluate((el) => el === document.activeElement))
  await dialog.getByLabel('Nombres').fill(`Paciente E2E Ficticio ${sfx}`)
  await dialog.getByLabel('Cédula').fill('0900000011')
  await dialog.getByRole('button', { name: 'Guardar paciente' }).click()
  await dialog.locator('#new-patient-cedula-error').waitFor({ timeout: 15000 })
  const cedula = dialog.getByLabel('Cédula')
  check('422 real: cédula duplicada junto al campo', (await cedula.getAttribute('aria-invalid')) === 'true' && /cédula/i.test(await dialog.locator('#new-patient-cedula-error').innerText()))
  check('422 real: foco en Cédula', await cedula.evaluate((el) => el === document.activeElement))
  await page.keyboard.press('Escape'); await settle(page)
  check('Escape cierra y devuelve el foco al disparador', !(await dialog.isVisible()) && await trigger.evaluate((el) => el === document.activeElement))
  await trigger.click()
  check('borrador conservado al reabrir', (await dialog.getByLabel('Nombres').inputValue()) === `Paciente E2E Ficticio ${sfx}` && await dialog.getByText('Se recuperaron los datos').isVisible())
  const newCedula = `0980${sfx}`
  await dialog.getByLabel('Cédula').fill(newCedula)
  await dialog.getByLabel('Teléfono').fill(`0980${sfx}`)
  let posts = 0
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/api/pacientes')) posts += 1 })
  const save = dialog.getByRole('button', { name: 'Guardar paciente' })
  await save.dblclick()
  // Se espera el cierre real del diálogo (fin del POST): /registrado/i coincidía antes con otros textos de la página.
  await dialog.waitFor({ state: 'hidden', timeout: 20000 })
  await settle(page)
  check('doble clic: un solo POST /pacientes', posts === 1, { posts })
  check('registro exitoso: aviso, diálogo cerrado y foco en el disparador', (await page.getByRole('status').filter({ hasText: /registrado/i }).count()) + (await page.getByText('Paciente registrado correctamente.').count()) > 0 && !(await dialog.isVisible()) && await trigger.evaluate((el) => el === document.activeElement))
  const firstRow = page.locator('.patients-row').first()
  const appearedFirst = await firstRow.filter({ hasText: `Paciente E2E Ficticio ${sfx}` }).waitFor({ timeout: 10000 }).then(() => true, () => false)
  check('el nuevo paciente aparece primero y resaltado en el listado', appearedFirst && /patients-row-new/.test(await firstRow.getAttribute('class')))
  const after = await metric()
  check('Dashboard: indicador de pacientes +1', after === before + 1, { before, after })

  // 6. Expediente: navegación, edición, persistencia, cambios sin guardar y foco.
  await page.goto(`${BASE}/pacientes`); await settle(page)
  await page.locator('.patients-row').first().click(); await settle(page)
  check('acceso al expediente desde el listado', await page.getByRole('heading', { level: 1, name: `Paciente E2E Ficticio ${sfx}` }).waitFor({ timeout: 10000 }).then(() => true, () => false))
  const tabs = page.getByRole('navigation', { name: 'Secciones del expediente' })
  for (const [label, path] of [['Diagnósticos', '/diagnosticos'], ['Evidencias clínicas', '/radiografias'], ['Historial clínico', '/historial']]) {
    await tabs.getByRole('link', { name: label }).click(); await settle(page)
    check(`pestaña ${label} → ${path} activa`, page.url().includes(path) && (await tabs.getByRole('link', { name: label }).getAttribute('aria-current')) === 'page')
  }
  const editButton = page.getByRole('button', { name: 'Editar datos' })
  await editButton.click()
  const editDialog = page.getByRole('dialog', { name: 'Editar datos del paciente' })
  check('«Guardar cambios» deshabilitado sin cambios', await editDialog.getByRole('button', { name: 'Guardar cambios' }).isDisabled())
  await editDialog.getByRole('button', { name: 'Cancelar' }).click()
  check('Cancelar devuelve el foco a «Editar datos»', await editButton.evaluate((el) => el === document.activeElement))
  await editButton.click()
  await editDialog.getByLabel('Dirección').fill(`Av. Ficticia ${sfx}`)
  // Desde la Etapa 4.3 la confirmación es el diálogo propio (ConfirmDialog), no window.confirm.
  let nativeDialogs = 0
  const onNative = (d) => { nativeDialogs += 1; void d.dismiss() }
  page.on('dialog', onNative)
  await page.keyboard.press('Escape')
  const discard = page.getByRole('alertdialog', { name: '¿Descartar los cambios?' })
  const asked = await discard.waitFor({ timeout: 5000 }).then(() => true, () => false)
  const safeFocus = asked && await discard.getByRole('button', { name: 'Seguir editando' }).evaluate((el) => el === document.activeElement)
  if (asked) await discard.getByRole('button', { name: 'Seguir editando' }).click()
  await settle(page, 300)
  page.off('dialog', onNative)
  check('cambios sin guardar: se pide confirmación y se conservan al rechazar', asked && safeFocus && nativeDialogs === 0 && !(await discard.isVisible()) && await editDialog.isVisible() && (await editDialog.getByLabel('Dirección').inputValue()) === `Av. Ficticia ${sfx}`, { asked, safeFocus, nativeDialogs })
  // Guardado lento (retraso de red simulado): escribir durante la solicitud no debe alterar lo enviado ni lo mostrado.
  let putBody = null
  await page.route('**/api/pacientes/*', async (route) => { if (route.request().method() === 'PUT') { putBody = route.request().postDataJSON(); await new Promise((r) => setTimeout(r, 1500)) } await route.continue() })
  await editDialog.getByRole('button', { name: 'Guardar cambios' }).click()
  await editDialog.getByRole('button', { name: 'Guardando…' }).waitFor({ timeout: 5000 })
  await editDialog.getByLabel('Dirección').press('End').catch(() => {})
  await page.keyboard.type(' EXTRA')
  check('durante el guardado los campos son de solo lectura', (await editDialog.getByLabel('Dirección').inputValue()) === `Av. Ficticia ${sfx}` && (await editDialog.getByLabel('Dirección').getAttribute('readonly')) !== null)
  await page.getByText('Paciente actualizado correctamente.').waitFor({ timeout: 15000 }).catch(() => {})
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  check('se envió exactamente lo visible antes de guardar', putBody?.direccion === `Av. Ficticia ${sfx}` && Object.keys(putBody ?? {}).length === 1, putBody)
  check('edición guardada con aviso', await page.getByText('Paciente actualizado correctamente.').isVisible())
  await page.reload(); await settle(page, 800)
  check('edición persiste tras recargar', (await page.locator('.patients-facts').innerText()).includes(`Av. Ficticia ${sfx}`))
  const patientUrl = page.url()

  // 7. Errores de conexión simulados (sin tocar el backend).
  await page.route('**/api/pacientes?**', (route) => route.abort())
  await page.route('**/api/pacientes', (route) => route.request().method() === 'GET' ? route.abort() : route.continue())
  await page.goto(`${BASE}/pacientes`); await settle(page, 1500)
  check('sin conexión: estado de error con «Reintentar»', await page.getByRole('button', { name: 'Reintentar' }).isVisible())
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await page.getByRole('button', { name: 'Reintentar' }).click(); await settle(page, 800)
  check('«Reintentar» recupera el listado', await page.locator('.patients-row').first().waitFor({ timeout: 10000 }).then(() => true, () => false))
  await page.route('**/api/pacientes', (route) => route.request().method() === 'POST' ? route.abort() : route.continue())
  await trigger.click()
  await dialog.getByRole('button', { name: 'Empezar de nuevo' }).click().catch(() => {})
  await dialog.getByLabel('Nombres').fill('Paciente Sin Conexión Ficticio'); await dialog.getByLabel('Cédula').fill(`0981${sfx}`)
  await dialog.getByRole('button', { name: 'Guardar paciente' }).click()
  await dialog.getByText('No fue posible comunicarse con el servidor').waitFor({ timeout: 15000 }).catch(() => {})
  check('sin conexión al registrar: mensaje claro y datos conservados', await dialog.getByText('No fue posible comunicarse con el servidor').isVisible() && (await dialog.getByLabel('Nombres').inputValue()) === 'Paciente Sin Conexión Ficticio')
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await page.keyboard.press('Escape')

  // 7b. Borrador solo en memoria: no llega al almacenamiento y desaparece al cerrar sesión.
  const logoutContext = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const lp = await logoutContext.newPage(); track(lp)
  await login(lp, 'asistente')
  await lp.goto(`${BASE}/pacientes`); await settle(lp)
  const lpTrigger = lp.getByRole('button', { name: 'Registrar paciente', exact: true })
  await lpTrigger.click()
  await lp.getByRole('dialog').getByLabel('Nombres').fill(`Borrador Ficticio ${sfx}`)
  await lp.keyboard.press('Escape'); await settle(lp, 200)
  const storage = await lp.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))
  check('borrador fuera de localStorage y sessionStorage', !storage.includes(`Borrador Ficticio ${sfx}`))
  await lpTrigger.click()
  check('borrador disponible en la misma sesión', (await lp.getByRole('dialog').getByLabel('Nombres').inputValue()) === `Borrador Ficticio ${sfx}`)
  await lp.keyboard.press('Escape'); await settle(lp, 200)
  await lp.getByRole('button', { name: /Asistente Ficticia/ }).click()
  await lp.getByRole('menuitem', { name: 'Cerrar sesión' }).or(lp.getByRole('button', { name: 'Cerrar sesión' })).first().click()
  await lp.waitForURL((url) => !url.pathname.startsWith('/pacientes')); await settle(lp)
  await login(lp, 'asistente')
  await lp.goto(`${BASE}/pacientes`); await settle(lp)
  await lp.getByRole('button', { name: 'Registrar paciente', exact: true }).click()
  check('tras cerrar sesión el borrador se elimina', (await lp.getByRole('dialog').getByLabel('Nombres').inputValue()) === '')
  await logoutContext.close()

  // 8. Paciente inexistente y acceso por URL sin sesión.
  await page.goto(`${BASE}/pacientes/00000000-0000-0000-0000-000000000000/historial`); await settle(page)
  check('paciente inexistente: «Paciente no encontrado»', await page.getByRole('heading', { name: 'Paciente no encontrado' }).isVisible())
  const anonymous = await browser.newContext(); const anon = await anonymous.newPage(); track(anon)
  await anon.goto(patientUrl); await settle(anon)
  check('sin sesión: el expediente por URL no se muestra', !anon.url().includes('/pacientes/') && !(await anon.getByRole('navigation', { name: 'Secciones del expediente' }).isVisible().catch(() => false)), anon.url())
  await anonymous.close()

  // 9. Asistente: puede consultar y editar (permiso existente), sin cambios de reglas.
  const assistantContext = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  await authenticate(assistantContext, 'asistente')
  const assistant = await assistantContext.newPage(); track(assistant)
  await assistant.goto(patientUrl); await settle(assistant)
  check('asistente: abre el expediente y ve «Editar datos»', await assistant.getByRole('button', { name: 'Editar datos' }).isVisible())
  await assistantContext.close()

  check('sin errores JS ni respuestas 5xx', errors.length === 0, errors)
  await browser.close()
  // Limpieza: el paciente de prueba queda en la base desechable (el contrato no publica DELETE de pacientes).
  const ok = rec.save({ api: API, pacienteCreado: `Paciente E2E Ficticio ${sfx}` })
  process.exit(ok ? 0 : 1)
}

main().catch((error) => { console.error(error); process.exit(1) })
