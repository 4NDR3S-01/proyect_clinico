// Etapa 7 · Compatibilidad: mismo recorrido en Chrome, Edge, Firefox y WebKit (E2E_BROWSER_CHANNEL).
// Ambos roles, todas las rutas, seis anchos, horizontal, zoom (reflow a 640 y 320 px CSS) y movimiento reducido.
// Solo lectura salvo las descargas CSV (no escriben en el servidor). WebKit es una aproximación: no equivale a Safari real.
// Uso: E2E_BROWSER_CHANNEL=firefox node e2e/etapa7-compatibilidad.e2e.cjs [archivo.json]
const fs = require('fs')
const os = require('os')
const path = require('path')
const { BASE, CHANNEL, ENGINE, api, apiToken, assertDisposableEnvironment, launch, login, outputPath, recorder, runAxe, settle } = require('./lib.cjs')

const ROUTES = {
  doctora: ['/', '/agenda', '/citas-medicas', '/pacientes', '/actividades', '/caja', '/servicios', '/reportes', '/usuarios', '/configuracion'],
  asistente: ['/', '/agenda', '/citas-medicas', '/pacientes', '/actividades', '/usuarios'],
}
const WIDTHS = [375, 768, 1024, 1280, 1440, 1920]
const height = (width) => (width < 768 ? 812 : width < 1280 ? 1024 : 900)

/** Contenido de una descarga (saveAs funciona también con navegadores remotos). */
async function downloadText(download) {
  const file = path.join(os.tmpdir(), `etapa7-${Date.now()}-${download.suggestedFilename()}`)
  await download.saveAs(file)
  const text = fs.readFileSync(file, 'utf8')
  fs.rmSync(file, { force: true })
  return text
}

async function layoutOf(page) {
  return page.evaluate(() => {
    const overflow = document.documentElement.scrollWidth > innerWidth + 1
    // Textos recortados sin elipsis ni ajuste: botones y enlaces cuyo contenido no cabe.
    const clipped = [...document.querySelectorAll('button, a, [role="tab"], label')].filter((el) => {
      const style = getComputedStyle(el); const rect = el.getBoundingClientRect()
      return rect.width > 0 && el.scrollWidth > el.clientWidth + 2 && style.overflow !== 'visible' && style.textOverflow !== 'ellipsis' && !el.querySelector('[class*="ellipsis"], .truncate')
    }).map((el) => (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40)).slice(0, 5)
    return { overflow, clipped, path: location.pathname }
  })
}

async function ready(page) {
  await page.locator('main h1').first().waitFor({ timeout: 20000 }).catch(() => {})
  await settle(page, 600)
  await page.waitForFunction(() => !document.querySelector('.admin-spinner, .admin-skeleton'), null, { timeout: 20000 }).catch(() => {})
}

async function main() {
  const env = await assertDisposableEnvironment()
  const rec = recorder(process.argv[2] ?? outputPath(`etapa7-compatibilidad-${CHANNEL}.json`))
  const browser = await launch()
  rec.check(`navegador ${CHANNEL} (${ENGINE}) ${browser.version()}`, true)
  const token = await apiToken('doctora')
  const { data } = await api('GET', '/pacientes?per_page=1', null, token)
  const patient = data.data[0]

  for (const role of Object.keys(ROUTES)) {
    // 1. Inicio de sesión real por la interfaz (una vez por rol y navegador).
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('response', (response) => { if (response.status() >= 500) errors.push(`HTTP ${response.status()} ${response.url()}`) })
    page.on('dialog', (dialog) => { errors.push(`diálogo nativo: ${dialog.type()}`); void dialog.dismiss() })
    await login(page, role)
    await ready(page)
    rec.check(`${role}: inicio de sesión por la interfaz y Dashboard`, await page.getByRole('heading', { level: 1 }).first().isVisible())

    // 2. Todas las rutas en seis anchos: encabezado, axe (375 y 1440 en todos los motores; todos los anchos en Chromium), desbordamiento y recortes.
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: height(width) })
      for (const route of ROUTES[role]) {
        await page.goto(`${BASE}${route}`)
        await ready(page)
        const layout = await layoutOf(page)
        const axe = ENGINE === 'chromium' || width === 375 || width === 1440 ? await runAxe(page) : []
        const h1 = await page.locator('main h1').first().isVisible().catch(() => false)
        rec.check(`${role} ${width}px ${route}: visible, axe 0, sin desbordamiento ni textos recortados`, h1 && axe.length === 0 && !layout.overflow && layout.clipped.length === 0, { axe, layout })
      }
    }

    // 3. Horizontal (812×375), zoom 200 % (640 px CSS) y 400 % / reflow WCAG 1.4.10 (320 px CSS).
    for (const [label, viewport] of [['horizontal 812×375', { width: 812, height: 375 }], ['zoom 200 % (640 px)', { width: 640, height: 450 }], ['zoom 400 % (320 px)', { width: 320, height: 256 }]]) {
      await page.setViewportSize(viewport)
      const bad = []
      for (const route of ROUTES[role]) {
        await page.goto(`${BASE}${route}`); await ready(page)
        const layout = await layoutOf(page)
        if (layout.overflow || !(await page.locator('main h1').first().isVisible().catch(() => false))) bad.push(layout)
      }
      rec.check(`${role} ${label}: todas las rutas sin desbordamiento horizontal`, bad.length === 0, bad)
    }

    // 4. Interacciones principales (1440 y 375).
    for (const width of [1440, 375]) {
      await page.setViewportSize({ width, height: height(width) })
      if (role === 'doctora') {
        await page.goto(`${BASE}/agenda`); await ready(page)
        const views = page.getByRole('group', { name: 'Vista de la agenda' })
        let viewsOk = true
        for (const view of ['Semana', 'Día', 'Mes']) {
          await views.getByRole('button', { name: view, exact: true }).click(); await settle(page, 300)
          viewsOk &&= (await views.getByRole('button', { name: view, exact: true }).getAttribute('aria-pressed')) === 'true'
        }
        rec.check(`${role} ${width}px: Agenda día, semana y mes`, viewsOk)
      }
      // Buscador global: Ctrl + K (⌘ K en WebKit/macOS no aplica en Windows), búsqueda y apertura del expediente.
      await page.goto(`${BASE}/`); await ready(page)
      await page.keyboard.press('Control+k')
      const palette = page.getByRole('dialog', { name: 'Buscar en el sistema' })
      const opened = await palette.waitFor({ timeout: 5000 }).then(() => true, () => false)
      let paletteOk = false
      if (opened) {
        await page.keyboard.type(patient.codigo_paciente)
        const option = palette.getByRole('option', { name: new RegExp(patient.nombres.split(' ')[0]) }).first()
        paletteOk = await option.waitFor({ timeout: 10000 }).then(() => true, () => false)
        if (paletteOk) { await option.click(); await page.waitForURL(new RegExp(`/pacientes/${patient.id}`), { timeout: 10000 }).catch(() => { paletteOk = false }) }
      }
      rec.check(`${role} ${width}px: Ctrl + K abre el buscador y lleva al expediente`, opened && paletteOk)
      // Expediente: secciones, resumen e impresión.
      await page.goto(`${BASE}/pacientes/${patient.id}/historial`); await ready(page)
      const tabs = page.getByRole('navigation', { name: 'Secciones del expediente' })
      const sections = await tabs.getByRole('link').allInnerTexts()
      let sectionsOk = sections.length === 3
      for (const name of sections) { await tabs.getByRole('link', { name }).click(); await ready(page); sectionsOk &&= (await layoutOf(page)).overflow === false }
      rec.check(`${role} ${width}px: expediente con 3 secciones navegables`, sectionsOk, sections)
      if (role === 'doctora') {
        await page.goto(`${BASE}/pacientes/${patient.id}/resumen`); await ready(page)
        rec.check(`${role} ${width}px: resumen clínico`, await page.getByRole('heading', { name: 'Estado del expediente' }).isVisible())
        await page.goto(`${BASE}/pacientes/${patient.id}/imprimir`); await ready(page)
        rec.check(`${role} ${width}px: vista de impresión`, await page.getByRole('button', { name: /Imprimir/ }).first().isVisible())
        // Exportaciones CSV: descarga real, BOM, separador y escape de fórmulas.
        await page.goto(`${BASE}/caja`); await ready(page)
        // El botón solo aparece con movimientos en el período: se usa el año en curso (datos ficticios de los guiones).
        await page.getByRole('group', { name: 'Período' }).getByRole('button', { name: 'Año', exact: true }).click(); await ready(page)
        const [cash] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.getByRole('button', { name: 'Exportar CSV' }).click()])
        const cashCsv = await downloadText(cash)
        rec.check(`${role} ${width}px: CSV de Caja descargado (BOM, «;», sin fórmulas sin escapar)`, cash.suggestedFilename().endsWith('.csv') && cashCsv.charCodeAt(0) === 0xfeff && cashCsv.includes(';') && !/(^|;)[=+@]/m.test(cashCsv.slice(1)), cash.suggestedFilename())
        await page.goto(`${BASE}/reportes`); await ready(page)
        const csvButton = page.getByRole('button', { name: /^Exportar CSV/ }).first()
        const [report] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), csvButton.click()])
        const reportCsv = await downloadText(report)
        rec.check(`${role} ${width}px: CSV de Reportes descargado`, report.suggestedFilename().endsWith('.csv') && reportCsv.charCodeAt(0) === 0xfeff, report.suggestedFilename())
      }
    }

    // 5. Movimiento reducido: sin animaciones en curso tras navegar y abrir diálogos.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 1440, height: 900 })
    const running = []
    for (const route of ROUTES[role]) {
      await page.goto(`${BASE}${route}`); await ready(page)
      running.push(...await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && Number(a.effect?.getComputedTiming().duration ?? 0) > 50 && Number(a.effect?.getComputedTiming().iterations) !== Infinity).map((a) => `${location.pathname} ${a.animationName ?? a.transitionProperty ?? a.constructor.name}`)))
    }
    rec.check(`${role}: con movimiento reducido no quedan animaciones largas en curso`, running.length === 0, running.slice(0, 10))
    await page.emulateMedia({ reducedMotion: null })

    // 6. Cierre de sesión.
    await page.goto(`${BASE}/`); await ready(page)
    await page.locator('button[aria-haspopup="menu"]').first().click()
    await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click()
    await page.waitForFunction(() => sessionStorage.getItem('clinic.access_token') === null, null, { timeout: 10000 }).catch(() => {})
    await settle(page, 500)
    const afterLogout = await page.evaluate(() => ({ token: sessionStorage.getItem('clinic.access_token'), path: location.pathname, text: document.body.innerText }))
    rec.check(`${role}: cierre de sesión (sin token ni contenido protegido)`, afterLogout.token === null && !/Bienvenida, Doctora|Bienvenido al consultorio/.test(afterLogout.text), afterLogout.path)
    rec.check(`${role}: sin errores JS, 5xx ni diálogos nativos`, errors.length === 0, errors.slice(0, 10))
    await context.close()
  }
  void env
  await browser.close()
  rec.save()
  process.exitCode = rec.results.every((r) => r.ok) ? 0 : 1
}

main().catch((error) => { console.error(error); process.exit(1) })
