// Regresión general: todos los módulos del personal con axe, desbordamiento y errores JS (doctora y asistente).
// Uso: npm run e2e:regresion -- [archivoResultado.json] [anchos separados por coma]
const { BASE, assertDisposableEnvironment, authenticate, launch, outputPath, settle, recorder, runAxe } = require('./lib.cjs')

const ROUTES = {
  doctora: ['/', '/agenda', '/citas-medicas', '/pacientes', '/actividades', '/caja', '/servicios', '/reportes', '/usuarios', '/configuracion'],
  asistente: ['/', '/agenda', '/citas-medicas', '/pacientes', '/actividades', '/usuarios'],
}

async function main() {
  await assertDisposableEnvironment()
  const rec = recorder(process.argv[2] ?? outputPath('regresion-general.json'))
  const widths = (process.argv[3] ?? '375,1440').split(',').map(Number)
  const browser = await launch()
  for (const role of Object.keys(ROUTES)) {
    for (const width of widths) {
      const context = await browser.newContext({ viewport: { width, height: width < 768 ? 812 : 900 }, reducedMotion: 'reduce' })
      await authenticate(context, role)
      const page = await context.newPage()
      const errors = []
      page.on('pageerror', (error) => errors.push(error.message))
      page.on('response', (response) => { if (response.status() >= 500) errors.push(`HTTP ${response.status()} ${response.url()}`) })
      for (const route of ROUTES[role]) {
        await page.goto(`${BASE}${route}`)
        await page.locator('main h1').first().waitFor({ timeout: 15000 }).catch(() => {})
        await settle(page, 900)
        const layout = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth > innerWidth, path: location.pathname }))
        const violations = await runAxe(page)
        rec.check(`${role} ${width}px ${route}: axe sin violaciones y sin desbordamiento`, violations.length === 0 && !layout.overflow, { violations, layout })
      }
      rec.check(`${role} ${width}px: sin errores JS ni 5xx`, errors.length === 0, errors)
      await context.close()
    }
  }
  await browser.close()
  rec.save()
}

main().catch((error) => { console.error(error); process.exit(1) })
