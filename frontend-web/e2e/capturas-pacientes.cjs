// Capturas + axe + desbordamiento de Pacientes y expediente por ancho.
// Uso: npm run e2e:capturas -- [carpetaSalida] [anchos separados por coma]
const path = require('path')
const { BASE, assertDisposableEnvironment, api, apiToken, authenticate, launch, outputPath, settle, recorder, runAxe } = require('./lib.cjs')

const HEIGHT = { 375: 812, 768: 1024, 1024: 768, 1280: 800, 1440: 900, 1920: 1080 }

async function main() {
  await assertDisposableEnvironment()
  const out = process.argv[2] ?? outputPath('capturas')
  const widths = (process.argv[3] ?? '375,768,1024,1280,1440,1920').split(',').map(Number)
  const rec = recorder(path.join(out, 'capturas.json'))
  const token = await apiToken('doctora')
  const { data } = await api('GET', '/pacientes?buscar=Lucía', null, token)
  const patient = data.data[0]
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
    await page.goto(`${BASE}/pacientes`)
    await page.locator('main a[href$="/historial"]').first().waitFor()
    await shot('pacientes')
    await page.goto(`${BASE}/pacientes/${encodeURIComponent(patient.id)}/historial`)
    await page.getByRole('heading', { name: patient.nombres }).waitFor()
    await shot('expediente')
    if (width === 375 || width === 1440) {
      await page.goto(`${BASE}/pacientes`)
      await page.getByRole('button', { name: 'Registrar paciente' }).first().click()
      await page.getByRole('dialog').waitFor()
      await shot('registro', false)
      await page.goto(`${BASE}/pacientes/${encodeURIComponent(patient.id)}/historial`)
      await page.getByRole('button', { name: 'Editar datos' }).click()
      await page.getByRole('dialog').waitFor()
      await shot('edicion', false)
    }
    rec.check(`${width}px sin errores JS`, errors.length === 0, errors)
    await context.close()
  }
  await browser.close()
  rec.save({ axe })
}

main().catch((error) => { console.error(error); process.exit(1) })
