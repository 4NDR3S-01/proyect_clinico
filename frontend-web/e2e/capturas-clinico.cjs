// Capturas + axe + desbordamiento del expediente clínico (historial, evaluación, odontograma, evidencias) y Actividades.
// Uso: npm run e2e:capturas-clinico -- [carpetaSalida] [anchos separados por coma]
const path = require('path')
const { BASE, assertDisposableEnvironment, api, apiToken, authenticate, launch, outputPath, settle, recorder, runAxe } = require('./lib.cjs')

const HEIGHT = { 375: 812, 768: 1024, 1024: 768, 1280: 800, 1440: 900, 1920: 1080 }

async function main() {
  await assertDisposableEnvironment()
  const out = process.argv[2] ?? outputPath('capturas-clinico')
  const widths = (process.argv[3] ?? '375,768,1024,1280,1440,1920').split(',').map(Number)
  const rec = recorder(path.join(out, 'capturas.json'))
  const token = await apiToken('doctora')
  const { data } = await api('GET', '/agenda?tipo=cita_medica', null, token)
  const patientId = data.data.find((item) => item.paciente_id && item.diagnostico)?.paciente_id
  if (!patientId) throw new Error('Ejecuta «npm run e2e:seed-clinico» antes de las capturas.')
  const record = `${BASE}/pacientes/${encodeURIComponent(patientId)}`
  const browser = await launch()
  const axe = {}
  for (const width of widths) {
    const context = await browser.newContext({ viewport: { width, height: HEIGHT[width] ?? 900 }, reducedMotion: 'reduce' })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await authenticate(context, 'doctora')
    const shot = async (name, full = true) => {
      await settle(page)
      await page.screenshot({ path: path.join(out, `${name}-${width}.png`), fullPage: full })
      const layout = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth > innerWidth, scrollWidth: document.documentElement.scrollWidth }))
      rec.check(`${name} ${width}px sin desbordamiento horizontal`, !layout.overflow, layout)
      const violations = await runAxe(page)
      axe[`${name}-${width}`] = violations
      rec.check(`${name} ${width}px axe sin violaciones`, violations.length === 0, violations)
    }
    await page.goto(`${record}/historial`)
    await page.locator('#clinical-history-title').waitFor()
    await shot('historial')
    await page.goto(`${record}/diagnosticos`)
    await page.getByRole('button', { name: 'Pieza 11', exact: true }).waitFor()
    await shot('odontograma')
    const target = await page.evaluate(() => { const boxes = [...document.querySelectorAll('.clinical-tooth')].map((el) => el.getBoundingClientRect()); return { teeth: boxes.length, minWidth: Math.min(...boxes.map((b) => b.width)), minHeight: Math.min(...boxes.map((b) => b.height)) } })
    rec.check(`odontograma ${width}px: 32 piezas con área táctil ≥ 32×44 px`, target.teeth === 32 && target.minWidth >= 32 && target.minHeight >= 44, target)
    await page.goto(`${record}/diagnosticos?apartado=diagnostico`)
    await page.locator('#clinical-evaluation-title').waitFor()
    await shot('diagnostico')
    await page.goto(`${record}/radiografias`)
    await page.locator('#evidence-title').waitFor()
    await shot('evidencias')
    await page.goto(`${BASE}/actividades`)
    await page.locator('main h1').first().waitFor()
    await shot('actividades')
    if (width === 375 || width === 1440) {
      await page.goto(`${record}/historial`)
      await page.getByRole('button', { name: 'Editar historial' }).click()
      await shot('historial-edicion')
      await page.goto(`${record}/radiografias`)
      await page.getByRole('button', { name: 'Registrar evidencia' }).click()
      await page.getByRole('dialog').waitFor()
      await shot('evidencia-registro', false)
      await page.goto(`${BASE}/actividades`)
      const create = page.getByRole('button', { name: 'Registrar actividad' }).first()
      await create.waitFor()
      await create.click(); await page.getByRole('dialog').waitFor(); await shot('actividad-registro', false)
    }
    rec.check(`${width}px sin errores JS`, errors.length === 0, errors)
    await context.close()
  }
  await browser.close()
  rec.save({ axe })
}

main().catch((error) => { console.error(error); process.exit(1) })
