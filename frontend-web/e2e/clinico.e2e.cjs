// Etapa 4.3 · Flujos reales del expediente clínico (historial, odontograma, evaluación y evidencias) contra el backend AISLADO.
// Requiere «npm run e2e:seed-clinico». Datos 100 % ficticios. Uso: npm run e2e:clinico -- [archivoResultado.json]
const fs = require('fs')
const os = require('os')
const path = require('path')
const { BASE, assertDisposableEnvironment, api, apiToken, authenticate, launch, outputPath, psql, settle, recorder } = require('./lib.cjs')

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

async function main() {
  const { env } = await assertDisposableEnvironment()
  const rec = recorder(process.argv[2] ?? outputPath('clinico.json'))
  const { check } = rec
  const token = await apiToken('doctora')
  const { data: agenda } = await api('GET', '/agenda?tipo=cita_medica', null, token)
  const patientId = agenda.data.find((item) => item.paciente_id && item.diagnostico)?.paciente_id
  if (!patientId) throw new Error('Ejecuta «npm run e2e:seed-clinico» antes de este script.')
  const record = `${BASE}/pacientes/${encodeURIComponent(patientId)}`
  const files = fs.mkdtempSync(path.join(os.tmpdir(), 'clinico-e2e-'))
  const sfx = String(Date.now()).slice(-6)
  const valid = path.join(files, `rx-ficticia-${sfx}.png`); fs.writeFileSync(valid, PNG)
  const text = path.join(files, 'nota-ficticia.txt'); fs.writeFileSync(text, 'dato ficticio')
  const fakePng = path.join(files, 'falsa-ficticia.png'); fs.writeFileSync(fakePng, 'esto no es una imagen')
  const big = path.join(files, 'grande-ficticia.pdf'); fs.writeFileSync(big, Buffer.alloc(21 * 1024 * 1024, 1))
  const evidenceCount = () => Number(psql(env, `SELECT count(*) FROM evidencias_clinicas WHERE paciente_id = '${patientId}'`))

  const browser = await launch()
  const errors = []
  const track = (page) => { page.on('pageerror', (e) => errors.push(e.message)); page.on('response', (r) => { if (r.status() >= 500) errors.push(`HTTP ${r.status()} ${r.url()}`) }); page.on('dialog', (d) => { errors.push(`diálogo nativo: ${d.message()}`); void d.dismiss() }) }
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await authenticate(context, 'doctora')
  const page = await context.newPage(); track(page)
  const confirmation = () => page.getByRole('alertdialog')

  // 1. Historial: edición, protección de cambios, persistencia.
  await page.goto(`${record}/historial`); await page.locator('#clinical-history-title').waitFor(); await settle(page)
  check('historial: sin bloque duplicado de identidad (3 datos de contacto)', (await page.locator('.clinical-history-aside dt').count()) === 3)
  await page.getByRole('button', { name: 'Editar historial' }).click()
  const surgery = page.getByRole('textbox', { name: 'Cirugías', exact: true })
  const surgeryText = `Exodoncia ficticia ${sfx}`
  await surgery.fill(surgeryText)
  await page.getByRole('link', { name: 'Diagnósticos' }).click()
  await confirmation().waitFor()
  check('historial: navegar con cambios abre la confirmación propia', await confirmation().isVisible())
  await confirmation().getByRole('button', { name: 'Seguir editando' }).click()
  await settle(page, 200)
  check('historial: «Seguir editando» conserva la ruta y el texto', page.url().endsWith('/historial') && (await surgery.inputValue()) === surgeryText)
  await surgery.focus()
  await page.keyboard.press('Control+Enter')
  await page.getByText('Historial clínico actualizado.').waitFor()
  await page.reload(); await page.locator('#clinical-history-title').waitFor(); await settle(page)
  check('historial: el cambio persiste tras recargar', await page.getByText(surgeryText).isVisible())

  // 2. Odontograma: selección, teclado, guardado y persistencia.
  await page.goto(`${record}/diagnosticos`); await page.getByRole('button', { name: 'Pieza 11', exact: true }).waitFor(); await settle(page)
  check('odontograma: 32 piezas', (await page.getByRole('button', { name: /^Pieza \d\d$/ }).count()) === 32)
  check('odontograma: editable tras guardados previos (observaciones nulas de Laravel)', await page.getByRole('radio', { name: 'Caries' }).isEnabled())
  await page.getByRole('button', { name: 'Pieza 11', exact: true }).focus()
  await page.keyboard.press('ArrowLeft')
  check('odontograma: flecha izquierda selecciona la pieza 12', (await page.getByRole('button', { name: 'Pieza 12', exact: true }).getAttribute('aria-pressed')) === 'true')
  const tooth = 17 + (Number(sfx) % 2) * 10 // 17 o 27, alterna entre ejecuciones
  await page.getByRole('button', { name: `Pieza ${tooth}`, exact: true }).click()
  const detail = page.getByRole('complementary', { name: `Detalle de la pieza ${tooth}` })
  const condition = Number(sfx) % 3 === 0 ? 'Restauración' : 'Caries'
  await detail.locator('label', { has: page.getByRole('radio', { name: condition }) }).click()
  const note = `Hallazgo ficticio ${sfx}`
  await detail.getByLabel('Observación').fill(note)
  check('odontograma: indica cambios pendientes', await page.getByText(/Cambios sin guardar · 1 pieza modificada/).isVisible())
  await page.getByRole('button', { name: 'Guardar odontograma' }).click()
  await page.getByText('Odontograma guardado correctamente.').waitFor()
  check('odontograma: retroalimentación visual en la pieza guardada', await page.getByRole('button', { name: `Pieza ${tooth}`, exact: true }).evaluate((el) => el.classList.contains('is-saved')))
  await page.reload(); await page.getByRole('button', { name: `Pieza ${tooth}`, exact: true }).click()
  check('odontograma: estado y observación persisten tras recargar', (await page.getByRole('radio', { name: condition }).isChecked()) && (await page.getByRole('complementary', { name: `Detalle de la pieza ${tooth}` }).getByLabel('Observación').inputValue()) === note)
  await page.getByRole('radio', { name: 'Ausente' }).check({ force: true })
  await page.getByRole('button', { name: 'Descartar cambios' }).click()
  await confirmation().getByRole('button', { name: 'Descartar cambios' }).click()
  await settle(page, 200)
  check('odontograma: descartar recupera lo guardado', await page.getByRole('radio', { name: condition }).isChecked())

  // Pieza sin observación (Laravel la guarda como null): tras recargar debe seguir editable.
  const bare = 36
  // Idempotente: alterna el estado según lo guardado, para que siempre haya un cambio que guardar.
  const previousBare = (await api('GET', `/odontogramas/paciente/${patientId}`, null, token)).data.odontograma?.datos?.frontend_web_v1?.teeth?.[String(bare)]
  const [bareLabel, bareValue] = previousBare?.condition === 'restauracion' ? ['Caries', 'caries'] : ['Restauración', 'restauracion']
  await page.getByRole('button', { name: `Pieza ${bare}`, exact: true }).click()
  const bareDetail = page.getByRole('complementary', { name: `Detalle de la pieza ${bare}` })
  await bareDetail.locator('label', { has: page.getByRole('radio', { name: bareLabel }) }).click()
  await bareDetail.getByLabel('Observación').fill('')
  await page.getByRole('button', { name: 'Guardar odontograma' }).click()
  await page.getByText('Odontograma guardado correctamente.').waitFor()
  const persistedBare = (await api('GET', `/odontogramas/paciente/${patientId}`, null, token)).data.odontograma.datos.frontend_web_v1.teeth[String(bare)]
  await page.reload(); await page.getByRole('button', { name: `Pieza ${bare}`, exact: true }).click()
  check('odontograma: pieza sin observación guardada (null en el backend) y editable tras recargar', persistedBare?.condition === bareValue && !persistedBare?.note && (await page.getByRole('radio', { name: bareLabel }).isChecked()) && (await page.getByRole('radio', { name: 'Ausente' }).isEnabled()) && (await page.getByText(/formato anterior|Solo lectura/).count()) === 0, persistedBare)

  // Modificación simultánea: otra sesión guarda una pieza mientras esta página tiene el odontograma abierto.
  const otherToken = await apiToken('doctora')
  const current = (await api('GET', `/odontogramas/paciente/${patientId}`, null, otherToken)).data.odontograma.datos
  const otherNote = `Otra sesión ${sfx}`
  const otherTeeth = { ...current.frontend_web_v1.teeth, 48: { condition: 'ausente', note: otherNote } }
  const otherSave = await api('PUT', `/odontogramas/paciente/${patientId}`, { datos: { ...current, frontend_web_v1: { ...current.frontend_web_v1, teeth: otherTeeth } } }, otherToken)
  await page.getByRole('button', { name: 'Pieza 46', exact: true }).click()
  await page.getByRole('complementary', { name: 'Detalle de la pieza 46' }).locator('label', { has: page.getByRole('radio', { name: 'Caries' }) }).click()
  await page.getByRole('button', { name: 'Guardar odontograma' }).click()
  await page.getByText(/Otra persona modificó este odontograma/).waitFor()
  const afterConflict = (await api('GET', `/odontogramas/paciente/${patientId}`, null, token)).data.odontograma.datos.frontend_web_v1.teeth
  check('concurrencia: el guardado se aborta sin sobrescribir la pieza de la otra sesión', otherSave.status === 200 && afterConflict['48']?.note === otherNote && afterConflict['46']?.condition !== 'caries', { status: otherSave.status, t48: afterConflict['48'], t46: afterConflict['46'] })
  check('concurrencia: los cambios locales siguen en pantalla', await page.getByRole('radio', { name: 'Caries' }).isChecked())
  await page.getByRole('button', { name: 'Consultar nuevamente' }).click()
  await confirmation().getByRole('button', { name: 'Descartar y consultar' }).click()
  await page.getByRole('button', { name: 'Pieza 48', exact: true }).click()
  check('concurrencia: «Consultar nuevamente» muestra la versión de la otra sesión y sigue editable', (await page.getByRole('radio', { name: 'Ausente' }).isChecked()) && (await page.getByRole('complementary', { name: 'Detalle de la pieza 48' }).getByLabel('Observación').inputValue()) === otherNote && (await page.getByRole('radio', { name: 'Caries' }).isEnabled()))

  // 3. Evaluación clínica: línea de tiempo real.
  await page.goto(`${record}/diagnosticos?apartado=diagnostico`); await settle(page)
  check('diagnósticos: línea de tiempo con registros reales', (await page.getByRole('list', { name: 'Historial de diagnósticos' }).getByRole('listitem').count()) >= 1)
  await page.getByRole('button', { name: 'Tratamientos', exact: true }).click(); await settle(page)
  check('tratamientos: apartado navegable', page.url().includes('apartado=tratamientos'))

  // 4. Evidencias: validaciones, 422 real, subida, vista previa y eliminación.
  await page.goto(`${record}/radiografias`); await page.locator('#evidence-title').waitFor(); await settle(page)
  const initial = evidenceCount()
  await page.getByRole('button', { name: 'Registrar evidencia' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Registrar evidencia clínica' })
  await dialog.getByLabel('Archivo').setInputFiles(text)
  check('evidencias: archivo no permitido rechazado al seleccionarlo', /JPG, PNG, WebP o PDF/.test(await dialog.getByRole('alert').innerText()))
  await dialog.getByLabel('Archivo').setInputFiles(big)
  check('evidencias: archivo de más de 20 MB rechazado sin enviarlo', /20 MB/.test(await dialog.getByRole('alert').innerText()))
  await dialog.getByLabel('Archivo').setInputFiles(fakePng)
  await dialog.getByRole('button', { name: 'Guardar evidencia' }).click()
  await dialog.getByRole('alert').waitFor()
  check('evidencias: 422 real del backend (contenido no válido) junto al formulario', (await dialog.getByRole('alert').innerText()).length > 0 && evidenceCount() === initial)
  await dialog.getByLabel('Archivo').setInputFiles(valid)
  await dialog.getByLabel('Descripción').fill(`Radiografía ficticia ${sfx}`)
  const save = dialog.getByRole('button', { name: 'Guardar evidencia' })
  await save.dblclick()
  await page.getByText('Evidencia clínica registrada correctamente.').waitFor({ timeout: 20000 }).catch(() => {})
  await settle(page)
  check('evidencias: doble clic → una sola evidencia nueva', evidenceCount() === initial + 1)
  const card = page.locator('.clinical-evidence-card', { hasText: `rx-ficticia-${sfx}.png` })
  check('evidencias: la tarjeta nueva aparece con su tipo', (await card.count()) === 1 && /Radiografía/.test(await card.innerText()))
  await card.getByRole('button', { name: /Vista previa|Abrir archivo/ }).first().click()
  const preview = page.getByRole('dialog', { name: `rx-ficticia-${sfx}.png` })
  await preview.waitFor()
  check('evidencias: vista previa por el endpoint autorizado (blob en memoria)', (await preview.locator('img').getAttribute('src'))?.startsWith('blob:'))
  await page.keyboard.press('Escape')
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }))
  check('evidencias: nada del archivo en almacenamiento del navegador', !stored.includes('blob:') && !stored.includes(`rx-ficticia-${sfx}`))
  await card.getByRole('button', { name: 'Eliminar evidencia' }).click()
  await confirmation().getByRole('button', { name: 'Volver' }).click()
  await settle(page, 200)
  check('evidencias: cancelar la eliminación no elimina', evidenceCount() === initial + 1)
  await card.getByRole('button', { name: 'Eliminar evidencia' }).click()
  await confirmation().getByRole('button', { name: 'Confirmar eliminación' }).click()
  await page.getByText(/eliminada correctamente/i).waitFor({ timeout: 15000 }).catch(() => {})
  await settle(page)
  check('evidencias: eliminación confirmada', evidenceCount() === initial && (await card.count()) === 0)

  // 5. Fallo de conexión y 401.
  await page.route('**/api/historiales-clinicos/**', (route) => route.abort('internetdisconnected'))
  await page.goto(`${record}/historial`); await settle(page, 800)
  check('conexión: el historial muestra error con «Reintentar»', await page.getByRole('button', { name: 'Reintentar' }).isVisible())
  await page.unroute('**/api/historiales-clinicos/**')
  await page.getByRole('button', { name: 'Reintentar' }).click(); await settle(page)
  check('conexión: «Reintentar» recupera el historial', await page.locator('#clinical-history-title').isVisible())
  await context.close()

  const expired = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  await expired.addInitScript(() => sessionStorage.setItem('clinic.access_token', '1|token-ficticio-invalido'))
  const p401 = await expired.newPage(); track(p401)
  await p401.goto(`${record}/historial`); await settle(p401, 800)
  check('401: con un token inválido no se muestra el expediente y se pide iniciar sesión', p401.url().includes('/acceso') && !(await p401.locator('#clinical-history-title').isVisible().catch(() => false)))
  await expired.close()

  // 6. Asistente: lectura sin acciones de escritura y 403 del backend.
  const assistant = await browser.newContext({ viewport: { width: 768, height: 1024 } })
  await authenticate(assistant, 'asistente')
  const pa = await assistant.newPage(); track(pa)
  await pa.goto(`${record}/historial`); await pa.locator('#clinical-history-title').waitFor(); await settle(pa)
  check('asistente: historial sin «Editar historial»', (await pa.getByRole('button', { name: 'Editar historial' }).count()) === 0)
  await pa.goto(`${record}/diagnosticos`); await pa.getByRole('button', { name: 'Pieza 11', exact: true }).waitFor(); await settle(pa)
  check('asistente: odontograma de solo lectura', (await pa.getByText('Solo lectura').isVisible()) && (await pa.getByRole('button', { name: 'Guardar odontograma' }).count()) === 0)
  await pa.goto(`${record}/radiografias`); await settle(pa)
  check('asistente: evidencias sin registrar ni eliminar', (await pa.getByRole('button', { name: /Registrar evidencia|Eliminar evidencia/ }).count()) === 0)
  const assistantToken = await apiToken('asistente')
  const forbidden = await api('PUT', `/odontogramas/paciente/${patientId}`, { datos: { frontend_web_v1: { teeth: {} } } }, assistantToken)
  check('403: el backend rechaza que la asistente guarde el odontograma', forbidden.status === 403, forbidden.status)
  await assistant.close()

  await browser.close()
  fs.rmSync(files, { recursive: true, force: true })
  check('sin errores JS, sin 5xx y sin diálogos nativos', errors.length === 0, errors)
  rec.save()
}

main().catch((error) => { console.error(error); process.exit(1) })
