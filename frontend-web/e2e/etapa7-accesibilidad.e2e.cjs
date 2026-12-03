// Etapa 7 · Accesibilidad con teclado y comprobaciones que Axe no cubre. Complementa (no sustituye) a Axe:
// cero violaciones de Axe no equivale a cumplir WCAG. Solo lectura (los formularios se abren y se descartan).
// Uso: node e2e/etapa7-accesibilidad.e2e.cjs [archivo.json]
const { BASE, CHANNEL, api, apiToken, assertDisposableEnvironment, authenticate, launch, outputPath, recorder, runAxe, settle } = require('./lib.cjs')

/** Petición de búsqueda de pacientes (GET /api/pacientes?…&buscar=…). */
const SEARCH_REQUEST = new RegExp('/api/pacientes\\?.*buscar=')

/** Nombre accesible aproximado del elemento con el foco. */
const focused = (page) => page.evaluate(() => {
  const el = document.activeElement
  if (!el || el === document.body) return { name: '(body)', visible: false }
  const label = el.getAttribute('aria-label') || (el.id && document.querySelector(`label[for="${el.id}"]`)?.textContent) || el.textContent || el.getAttribute('placeholder') || el.tagName
  const style = getComputedStyle(el)
  const ring = (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0) || (style.boxShadow && style.boxShadow !== 'none')
  return { name: label.trim().replace(/\s+/g, ' ').slice(0, 50), tag: el.tagName, visible: ring }
})

async function tabSequence(page, count, key = 'Tab') {
  const names = []
  for (let i = 0; i < count; i++) { await page.keyboard.press(key); names.push(await focused(page)) }
  return names
}

async function main() {
  await assertDisposableEnvironment()
  const rec = recorder(process.argv[2] ?? outputPath(`etapa7-accesibilidad-${CHANNEL}.json`))
  const browser = await launch()

  // 1. Acceso: orden de tabulación, Shift + Tab y foco visible.
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
    const page = await context.newPage()
    await page.goto(`${BASE}/acceso`); await settle(page, 500)
    const forward = await tabSequence(page, 6)
    const names = forward.map((f) => f.name)
    const user = names.findIndex((n) => /Usuario o cédula/i.test(n))
    const password = names.findIndex((n, i) => i > user && /Contraseña/i.test(n))
    const submit = names.findIndex((n, i) => i > password && /Iniciar sesión/i.test(n))
    rec.check('acceso: orden lógico usuario → contraseña → iniciar sesión', user >= 0 && password > user && submit > password, names)
    rec.check('acceso: cada control enfocado muestra un indicador de foco', forward.filter((f) => f.tag !== 'BODY' && f.name !== '(body)').every((f) => f.visible), forward)
    // Punto de partida explícito (el botón de envío): tras salir de la página, dónde queda el foco depende del motor.
    await page.getByRole('button', { name: 'Iniciar sesión' }).focus()
    const backward = (await tabSequence(page, submit - user, 'Shift+Tab')).map((f) => f.name)
    const expected = names.slice(user, submit).reverse()
    rec.check('acceso: Shift + Tab recorre exactamente el mismo orden al revés', JSON.stringify(backward) === JSON.stringify(expected), { backward, expected })
    await context.close()
  }

  const { data: list } = await api('GET', '/pacientes?per_page=1', null, await apiToken('doctora'))
  const patient = list.data[0]
  for (const role of ['doctora', 'asistente']) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    await authenticate(context, role)
    const page = await context.newPage()
    await page.goto(`${BASE}/pacientes`); await page.getByRole('heading', { level: 1, name: 'Pacientes' }).waitFor(); await settle(page, 600)

    // 2. Enlace de salto: primer Tab, visible al enfocarse y lleva el foco al contenido principal.
    await page.keyboard.press('Tab')
    const skip = await focused(page)
    const skipBox = await page.getByRole('link', { name: 'Saltar al contenido' }).boundingBox()
    await page.keyboard.press('Enter')
    const afterSkip = await page.evaluate(() => document.activeElement?.id)
    await page.keyboard.press('Tab')
    const firstInMain = await page.evaluate(() => Boolean(document.activeElement?.closest('main')))
    rec.check(`${role}: el primer Tab muestra «Saltar al contenido» y Enter lleva al contenido principal`, skip.name === 'Saltar al contenido' && skipBox && skipBox.y >= 0 && afterSkip === 'contenido-principal' && firstInMain, { skip, skipBox, afterSkip, firstInMain })

    // 3. Diálogos superpuestos: edición con cambios → Escape pide confirmación encima; Escape cierra solo la confirmación.
    //    (El alta de paciente no pide confirmación por diseño: conserva el borrador; lo cubre el E2E de Pacientes.)
    await page.goto(`${BASE}/pacientes/${patient.id}/historial`); await page.getByRole('heading', { name: 'Historial clínico' }).waitFor(); await settle(page, 400)
    const trigger = page.getByRole('button', { name: 'Editar datos' })
    // Espera al botón (se pinta tras cargar el paciente): con count() un motor más lento lo daba por «no aplicable».
    if (!(await trigger.waitFor({ timeout: 10000 }).then(() => true, () => false))) rec.check(`${role}: diálogos superpuestos — no aplicable (sin permiso de edición)`, true)
    else {
      await trigger.focus(); await page.keyboard.press('Enter')
      const form = page.getByRole('dialog', { name: 'Editar datos del paciente' })
      await form.waitFor()
      const initialFocus = await focused(page)
      const field = form.getByLabel('Dirección')
      const original = await field.inputValue()
      await field.fill(`${original} Acc`)
      await page.keyboard.press('Escape')
      const confirm = page.getByRole('alertdialog', { name: '¿Descartar los cambios?' })
      const stacked = await confirm.waitFor({ timeout: 5000 }).then(() => true, () => false)
      const confirmFocus = await focused(page)
      const trapped = []
      for (let i = 0; i < 4; i++) { await page.keyboard.press('Tab'); trapped.push(await page.evaluate(() => Boolean(document.activeElement?.closest('[role="alertdialog"]')))) }
      await page.keyboard.press('Escape')
      await settle(page, 300)
      const formStill = await form.isVisible() && !(await confirm.isVisible())
      const value = await field.inputValue()
      rec.check(`${role}: el diálogo de edición recibe el foco inicial dentro del diálogo`, await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]'))), initialFocus)
      rec.check(`${role}: Escape con cambios abre una confirmación encima con el foco en la opción segura`, stacked && /Seguir editando/.test(confirmFocus.name), confirmFocus)
      rec.check(`${role}: Tab queda atrapado en el diálogo superior`, trapped.every(Boolean), trapped)
      rec.check(`${role}: Escape cierra solo la confirmación y conserva lo escrito`, formStill && value === `${original} Acc`, value)
      await page.keyboard.press('Escape')
      await confirm.getByRole('button', { name: 'Descartar cambios' }).click()
      await form.waitFor({ state: 'detached' })
      rec.check(`${role}: al descartar, el foco vuelve al botón que abrió el diálogo`, await trigger.evaluate((el) => el === document.activeElement))
    }

    // 4. Regiones dinámicas (WCAG 4.1.3): una búsqueda lenta se anuncia con role="status" y un fallo con role="alert".
    await page.goto(`${BASE}/pacientes`); await page.getByRole('heading', { level: 1, name: 'Pacientes' }).waitFor(); await settle(page, 400)
    await page.route(SEARCH_REQUEST, async (route) => { await new Promise((resolve) => setTimeout(resolve, 1500)); await route.continue().catch(() => {}) })
    await page.getByLabel('Buscar pacientes').fill(patient.codigo_paciente)
    const status = await page.getByRole('status').first().waitFor({ timeout: 5000 }).then(() => true, () => false)
    await page.unroute(SEARCH_REQUEST)
    await page.route(SEARCH_REQUEST, (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Error simulado"}' }))
    await page.getByLabel('Buscar pacientes').fill(`${patient.codigo_paciente}9`)
    const alert = await page.getByRole('alert').first().waitFor({ timeout: 8000 }).then(() => true, () => false)
    await page.unroute(SEARCH_REQUEST)
    rec.check(`${role}: la búsqueda en curso se anuncia (role=status) y el fallo también (role=alert)`, status && alert, { status, alert })

    // 5. Objetivos táctiles a 375 px: mínimo WCAG 2.5.8 (24×24 px), se informa también de los < 44 px (recomendación).
    await page.setViewportSize({ width: 375, height: 812 })
    const routes = role === 'doctora' ? ['/', '/agenda', '/pacientes', '/actividades', '/caja', '/reportes', '/servicios', '/usuarios', '/configuracion'] : ['/', '/agenda', '/pacientes', '/actividades', '/usuarios']
    const small = []; let under44 = 0; let total = 0
    for (const route of routes) {
      await page.goto(`${BASE}${route}`); await page.locator('main h1').first().waitFor({ timeout: 15000 }).catch(() => {}); await settle(page, 600)
      const result = await page.evaluate(() => {
        const out = { small: [], under44: 0, total: 0 }
        for (const el of document.querySelectorAll('a[href], button, input:not([type="hidden"]), select, textarea, [role="button"], [role="tab"], [role="option"], [role="menuitem"]')) {
          const rect = el.getBoundingClientRect()
          if (rect.width === 0 || rect.height === 0 || getComputedStyle(el).visibility === 'hidden') continue
          if (el.closest('p, li span, td') && el.tagName === 'A' && el.closest('p')) continue // enlaces dentro de un texto: excepción de WCAG 2.5.8
          if (el.classList.contains('admin-skip-link')) continue
          out.total++
          if (rect.width < 44 || rect.height < 44) out.under44++
          if (rect.width < 24 || rect.height < 24) out.small.push(`${location.pathname} ${(el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 30)} ${Math.round(rect.width)}×${Math.round(rect.height)}`)
        }
        return out
      })
      small.push(...result.small); under44 += result.under44; total += result.total
    }
    rec.check(`${role} 375 px: todos los controles miden al menos 24×24 px (WCAG 2.5.8)`, small.length === 0, { menores24: small.slice(0, 12), menores44: under44, total })

    // 6. Zoom del texto al 200 % (WCAG 1.4.4): sin desbordamiento horizontal ni Axe nuevos.
    const zoomIssues = []
    for (const width of [768, 1280]) for (const route of routes) {
      await page.setViewportSize({ width, height: 900 })
      await page.goto(`${BASE}${route}`); await page.locator('main h1').first().waitFor({ timeout: 15000 }).catch(() => {})
      await page.addStyleTag({ content: 'html { font-size: 200% !important; }' }); await settle(page, 500)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)
      const axe = await runAxe(page)
      if (overflow || axe.length) zoomIssues.push({ width, route, overflow, axe })
    }
    rec.check(`${role}: texto al 200 % (768 y 1280 px, todas sus rutas) sin desbordamiento horizontal ni violaciones de Axe`, zoomIssues.length === 0, zoomIssues)
    await context.close()
  }

  // 7. Movimiento reducido en el acceso y la portada pública (animaciones decorativas).
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' })
    const page = await context.newPage()
    const running = []
    for (const route of ['/inicio', '/acceso']) {
      await page.goto(`${BASE}${route}`); await settle(page, 800)
      running.push(...await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && Number(a.effect?.getComputedTiming().duration ?? 0) > 50).map((a) => `${location.pathname} ${a.animationName ?? a.transitionProperty}`)))
    }
    rec.check('portada y acceso: con movimiento reducido no hay animaciones en curso', running.length === 0, running)
    await context.close()
  }

  await browser.close()
  rec.save()
}

main().catch((error) => { console.error(error); process.exit(1) })
