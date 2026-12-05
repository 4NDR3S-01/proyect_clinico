// Etapa 6.1 · Medición de rendimiento de laboratorio sobre el BUILD DE PRODUCCIÓN (vite preview) y el backend aislado.
// Solo lectura: inicia sesión y navega; no crea, edita ni elimina registros.
// Uso: E2E_BASE_URL=http://127.0.0.1:4180 node e2e/rendimiento.perf.cjs <etiqueta> [repeticiones]
const fs = require('fs')
const { BASE, API, assertDisposableEnvironment, api, apiToken, launch, outputPath } = require('./lib.cjs')

const label = process.argv[2] ?? 'medicion'
const RUNS = Number(process.argv[3] ?? 3)

// Perfiles: escritorio sin limitación y móvil con la limitación de Lighthouse («Slow 4G» + CPU ×4).
const PROFILES = {
  escritorio: { viewport: { width: 1440, height: 900 }, cpu: 1, network: null },
  movil: { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, cpu: 4, network: { latency: 150, downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8 } },
}

const OBSERVERS = () => {
  const store = (window.__perf = { lcp: 0, cls: 0, long: [], events: [], fcp: 0 })
  const observe = (type, fn, extra = {}) => { try { new PerformanceObserver((list) => list.getEntries().forEach(fn)).observe({ type, buffered: true, ...extra }) } catch { /* no soportado */ } }
  observe('largest-contentful-paint', (entry) => { store.lcp = entry.startTime })
  observe('paint', (entry) => { if (entry.name === 'first-contentful-paint') store.fcp = entry.startTime })
  observe('layout-shift', (entry) => { if (!entry.hadRecentInput) store.cls += entry.value })
  observe('longtask', (entry) => store.long.push([entry.startTime, entry.duration]))
  observe('event', (entry) => store.events.push([entry.name, entry.startTime, entry.duration]), { durationThreshold: 16 })
}

async function instrument(context, page, profile) {
  const cdp = await context.newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Performance.enable')
  if (profile.cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: profile.cpu })
  if (profile.network) await cdp.send('Network.emulateNetworkConditions', { offline: false, ...profile.network })
  const requests = new Map()
  cdp.on('Network.requestWillBeSent', (e) => { if (!requests.has(e.requestId)) requests.set(e.requestId, { url: e.request.url, method: e.request.method, type: e.type, start: e.timestamp, end: null, bytes: 0, status: 0, cached: false }) })
  cdp.on('Network.responseReceived', (e) => { const r = requests.get(e.requestId); if (r) { r.status = e.response.status; r.cached = e.response.fromDiskCache || e.response.fromMemoryCache || e.response.status === 304 } })
  cdp.on('Network.requestServedFromCache', (e) => { const r = requests.get(e.requestId); if (r) r.cached = true })
  cdp.on('Network.loadingFinished', (e) => { const r = requests.get(e.requestId); if (r) { r.end = e.timestamp; r.bytes = e.encodedDataLength } })
  cdp.on('Network.loadingFailed', (e) => { const r = requests.get(e.requestId); if (r) { r.end = e.timestamp; r.failed = true } })
  const now = async () => (await cdp.send('Runtime.evaluate', { expression: 'performance.timeOrigin + performance.now()', returnByValue: true })).result.value
  return { cdp, requests, now }
}

const isApi = (url) => url.startsWith(API)
/** Encabezado (h1 o h2) que demuestra que la ruta de destino ya está en pantalla. */
const MARKERS = { dashboard: 'Bienvenida, Doctora', agenda: 'Agenda', pacientes: 'Pacientes', expediente: 'Historial clínico', resumen: 'Estado del expediente', caja: 'Caja', reportes: 'Reportes' }
const pendingApi = (requests) => [...requests.values()].filter((r) => isApi(r.url) && r.end === null).length

/**
 * Listo = se ve la página de destino (encabezado esperado), sin peticiones API pendientes durante 300 ms y sin
 * indicadores de carga. El marcador es necesario: React Router navega como transición y mantiene la página
 * anterior visible mientras descarga el fragmento de la nueva, sin indicador de carga.
 */
async function waitReady(page, requests, marker = null, timeout = 60_000) {
  const started = Date.now()
  let quietSince = null
  while (Date.now() - started < timeout) {
    const busy = pendingApi(requests) > 0 || await page.evaluate((text) => Boolean(document.querySelector('.admin-spinner, .admin-skeleton, [aria-busy="true"]')) || !document.querySelector('h1') || (text !== null && ![...document.querySelectorAll('h1, h2')].some((h) => h.textContent.trim() === text)), marker)
    if (!busy) { quietSince ??= Date.now(); if (Date.now() - quietSince >= 300) return Date.now() - 300 }
    else quietSince = null
    await page.waitForTimeout(50)
  }
  throw new Error(`Tiempo de espera agotado en ${page.url()}`)
}

/** Resume las peticiones iniciadas desde `fromSec` (marca CDP, segundos). Separa el tiempo con API en curso. */
function summarize(requests, fromSec, toSec) {
  const list = [...requests.values()].filter((r) => r.start >= fromSec - 0.001 && r.start <= toSec)
  const by = (pred) => list.filter(pred)
  const sum = (items) => items.reduce((total, r) => total + (r.bytes || 0), 0)
  const apiList = by((r) => isApi(r.url))
  const intervals = apiList.map((r) => [r.start, r.end ?? toSec]).sort((a, b) => a[0] - b[0])
  let union = 0, curStart = null, curEnd = null
  for (const [s, e] of intervals) { if (curEnd === null || s > curEnd) { if (curEnd !== null) union += curEnd - curStart; curStart = s; curEnd = e } else curEnd = Math.max(curEnd, e) }
  if (curEnd !== null) union += curEnd - curStart
  const urls = apiList.map((r) => `${r.method} ${r.url.replace(API, '')}`)
  const duplicates = [...new Set(urls.filter((u, i) => urls.indexOf(u) !== i))]
  return {
    peticiones: list.length,
    api: apiList.filter((r) => r.method !== 'OPTIONS').length,
    preflight: apiList.filter((r) => r.method === 'OPTIONS').length,
    apiDuplicadas: duplicates,
    apiDetalle: apiList.map((r) => ({ url: `${r.method} ${r.url.replace(API, '')}`, ms: Math.round(((r.end ?? toSec) - r.start) * 1000), status: r.status })),
    msConApiEnCurso: Math.round(union * 1000),
    jsKB: +(sum(by((r) => r.type === 'Script')) / 1024).toFixed(1),
    cssKB: +(sum(by((r) => r.type === 'Stylesheet')) / 1024).toFixed(1),
    imgKB: +(sum(by((r) => r.type === 'Image')) / 1024).toFixed(1),
    totalKB: +(sum(list) / 1024).toFixed(1),
    desdeCache: by((r) => r.cached).length,
    estaticos: by((r) => !isApi(r.url)).map((r) => r.url.replace(BASE, '')).filter((u) => !u.startsWith('data:')),
  }
}

async function perfSnapshot(page, cdp, sinceMs = 0) {
  const data = await page.evaluate((since) => {
    const p = window.__perf ?? { long: [], events: [] }
    const nav = performance.getEntriesByType('navigation')[0]
    const long = p.long.filter(([s]) => s >= since)
    const events = p.events.filter(([, s]) => s >= since)
    return {
      fcp: Math.round(p.fcp), lcp: Math.round(p.lcp), cls: +p.cls.toFixed(4),
      ttfb: nav ? Math.round(nav.responseStart) : null, dcl: nav ? Math.round(nav.domContentLoadedEventEnd) : null, load: nav ? Math.round(nav.loadEventEnd) : null,
      tareasLargas: long.length, msTareasLargas: Math.round(long.reduce((t, [, d]) => t + d, 0)), tbt: Math.round(long.reduce((t, [, d]) => t + Math.max(0, d - 50), 0)),
      eventoMaxMs: Math.round(Math.max(0, ...events.map(([, , d]) => d))),
    }
  }, sinceMs)
  const metrics = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]))
  return { ...data, heapMB: +(metrics.JSHeapUsedSize / 1048576).toFixed(1), nodos: metrics.Nodes }
}

/** Navegación SPA equivalente a pulsar un enlace interno (el router escucha popstate). */
async function spaNavigate(page, path) {
  await page.evaluate((target) => { window.history.pushState({}, '', target); window.dispatchEvent(new PopStateEvent('popstate', { state: {} })) }, path)
}

async function measureLoad(browser, profile, url, { token, marker = null } = {}) {
  const context = await browser.newContext({ viewport: profile.viewport, isMobile: profile.isMobile, hasTouch: profile.hasTouch, serviceWorkers: 'block' })
  if (token) await context.addInitScript((value) => { if (!sessionStorage.getItem('clinic.access_token')) sessionStorage.setItem('clinic.access_token', value) }, token)
  await context.addInitScript(OBSERVERS)
  const page = await context.newPage()
  const { cdp, requests } = await instrument(context, page, profile)
  const results = {}
  for (const phase of ['fria', 'caliente']) {
    requests.clear()
    const t0 = Date.now()
    if (phase === 'fria') await page.goto(url, { waitUntil: 'load' }); else await page.reload({ waitUntil: 'load' })
    const readyAt = await waitReady(page, requests, marker)
    // React inserta las imágenes después del evento load: se espera a las visibles para que el LCP sea el real.
    await page.waitForFunction(() => [...document.images].filter((img) => { const r = img.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.width > 0 }).every((img) => img.complete), null, { timeout: 120_000 })
    const imagesAt = Date.now()
    await page.waitForTimeout(phase === 'fria' ? 600 : 300) // deja que LCP/CLS se asienten
    const all = [...requests.values()]
    const from = Math.min(...all.map((r) => r.start))
    results[phase] = { msHastaListo: readyAt - t0, msHastaImagenes: imagesAt - t0, ...await perfSnapshot(page, cdp), red: summarize(requests, from, Infinity) }
  }
  await context.close()
  return results
}

async function measureSession(browser, profile, token, patientId) {
  const context = await browser.newContext({ viewport: profile.viewport, isMobile: profile.isMobile, hasTouch: profile.hasTouch, serviceWorkers: 'block' })
  await context.addInitScript((value) => { if (!sessionStorage.getItem('clinic.access_token')) sessionStorage.setItem('clinic.access_token', value) }, token)
  await context.addInitScript(OBSERVERS)
  const page = await context.newPage()
  const { cdp, requests, now } = await instrument(context, page, profile)
  await page.goto(`${BASE}/`, { waitUntil: 'load' })
  await waitReady(page, requests, MARKERS.dashboard)
  const routes = [['agenda', '/agenda'], ['pacientes', '/pacientes'], ['expediente', `/pacientes/${patientId}/historial`], ['resumen', `/pacientes/${patientId}/resumen`], ['caja', '/caja'], ['reportes', '/reportes'], ['dashboard', '/']]
  const navigation = { primera: {}, segunda: {} }
  const heap = []
  for (const pass of ['primera', 'segunda']) {
    for (const [name, path] of routes) {
      const sinceMs = await page.evaluate(() => performance.now())
      const from = (await cdp.send('Runtime.evaluate', { expression: '0' }), Date.now())
      const fromSec = [...requests.values()].reduce((m, r) => Math.max(m, r.start), 0) + 0.0005
      await spaNavigate(page, path)
      const readyAt = await waitReady(page, requests, MARKERS[name])
      const snap = await perfSnapshot(page, cdp, sinceMs)
      navigation[pass][name] = { msHastaListo: readyAt - from, tareasLargas: snap.tareasLargas, tbt: snap.tbt, red: summarize(requests, fromSec, Infinity) }
    }
    await cdp.send('HeapProfiler.collectGarbage')
    heap.push((await perfSnapshot(page, cdp)).heapMB)
  }
  // Interacciones (aproximación a INP mediante Event Timing): vistas de Agenda y paleta Ctrl + K.
  const interactions = {}
  await spaNavigate(page, '/agenda'); await waitReady(page, requests, MARKERS.agenda)
  for (const view of ['Semana', 'Día', 'Mes']) {
    const since = await page.evaluate(() => performance.now())
    await page.getByRole('group', { name: 'Vista de la agenda' }).getByRole('button', { name: view, exact: true }).click()
    await waitReady(page, requests)
    await page.waitForTimeout(200)
    interactions[`agenda-${view}`] = (await perfSnapshot(page, cdp, since)).eventoMaxMs
  }
  {
    const since = await page.evaluate(() => performance.now())
    const t0 = Date.now()
    await page.keyboard.press('Control+k')
    await page.getByRole('dialog').waitFor()
    const open = Date.now() - t0
    await page.keyboard.type('a', { delay: 30 })
    await waitReady(page, requests)
    await page.waitForTimeout(200)
    interactions['paleta-apertura-ms'] = open
    interactions['paleta-evento-max'] = (await perfSnapshot(page, cdp, since)).eventoMaxMs
    await page.keyboard.press('Escape')
  }
  for (let cycle = 0; cycle < 3; cycle++) for (const [name, path] of routes) { await spaNavigate(page, path); await waitReady(page, requests, MARKERS[name]) }
  await cdp.send('HeapProfiler.collectGarbage')
  heap.push((await perfSnapshot(page, cdp)).heapMB)
  void now
  await context.close()
  return { navegacion: navigation, interacciones: interactions, heapMBTrasCiclos: heap }
}

async function measureLogin(browser, profile) {
  const context = await browser.newContext({ viewport: profile.viewport, isMobile: profile.isMobile, hasTouch: profile.hasTouch, serviceWorkers: 'block' })
  await context.addInitScript(OBSERVERS)
  const page = await context.newPage()
  const { cdp, requests } = await instrument(context, page, profile)
  await page.goto(`${BASE}/acceso`, { waitUntil: 'load' })
  await waitReady(page, requests)
  await page.getByLabel('Usuario o cédula').fill('doctora')
  await page.getByLabel('Contraseña', { exact: true }).fill(process.env.QA_PASSWORD)
  const fromSec = [...requests.values()].reduce((m, r) => Math.max(m, r.start), 0) + 0.0005
  const since = await page.evaluate(() => performance.now())
  const t0 = Date.now()
  await page.getByRole('button', { name: 'Iniciar sesión' }).click()
  await page.waitForURL((url) => !url.pathname.startsWith('/acceso'), { timeout: 60_000 })
  const readyAt = await waitReady(page, requests, MARKERS.dashboard)
  const snap = await perfSnapshot(page, cdp, since)
  await context.close()
  return { msHastaDashboard: readyAt - t0, tareasLargas: snap.tareasLargas, tbt: snap.tbt, red: summarize(requests, fromSec, Infinity) }
}

const median = (values) => { const v = values.filter((x) => typeof x === 'number').sort((a, b) => a - b); return v.length ? v[Math.floor((v.length - 1) / 2)] : null }

;(async () => {
  await assertDisposableEnvironment()
  const html = await fetch(BASE).then((r) => r.text())
  if (html.includes('/@vite/client')) throw new Error('E2E_BASE_URL apunta al servidor de desarrollo; mide sobre el build de producción (vite preview).')
  const token = await apiToken('doctora')
  const { data } = await api('GET', '/pacientes?per_page=1', null, token)
  const patientId = (data?.data ?? data)?.[0]?.id
  if (!patientId) throw new Error('No hay pacientes ficticios para medir el expediente.')
  const browser = await launch()
  const raw = { etiqueta: label, fecha: new Date().toISOString(), base: BASE, navegador: browser.version(), repeticiones: RUNS, perfiles: {} }
  for (const [name, profile] of Object.entries(PROFILES)) {
    const runs = []
    for (let i = 0; i < RUNS; i++) {
      console.log(`${name} · repetición ${i + 1}/${RUNS}`)
      const run = {}
      run.acceso = await measureLoad(browser, profile, `${BASE}/acceso`)
      run.inicioPublico = await measureLoad(browser, profile, `${BASE}/inicio`)
      run.dashboardRecarga = await measureLoad(browser, profile, `${BASE}/`, { token, marker: MARKERS.dashboard })
      run.expedienteRecarga = await measureLoad(browser, profile, `${BASE}/pacientes/${patientId}/historial`, { token, marker: MARKERS.expediente })
      run.sesion = await measureSession(browser, profile, token, patientId)
      if (i === 0) run.login = await measureLogin(browser, profile) // 1 inicio de sesión por perfil (límite del backend: 5/min por usuario)
      runs.push(run)
    }
    raw.perfiles[name] = runs
  }
  await browser.close()
  // Resumen con medianas.
  const pick = (runs, fn) => median(runs.map((r) => { try { return fn(r) } catch { return null } }))
  const summary = {}
  for (const [name, runs] of Object.entries(raw.perfiles)) {
    const s = (summary[name] = {})
    for (const page of ['acceso', 'inicioPublico', 'dashboardRecarga', 'expedienteRecarga']) for (const phase of ['fria', 'caliente']) {
      s[`${page}.${phase}`] = Object.fromEntries(['msHastaListo', 'msHastaImagenes', 'fcp', 'lcp', 'cls', 'tareasLargas', 'tbt', 'heapMB'].map((k) => [k, pick(runs, (r) => r[page][phase][k])]).concat(['peticiones', 'jsKB', 'cssKB', 'imgKB', 'totalKB', 'msConApiEnCurso', 'api'].map((k) => [k, pick(runs, (r) => r[page][phase].red[k])])))
    }
    for (const pass of ['primera', 'segunda']) for (const route of Object.keys(runs[0].sesion.navegacion[pass])) {
      s[`nav.${pass}.${route}`] = Object.fromEntries([['msHastaListo', pick(runs, (r) => r.sesion.navegacion[pass][route].msHastaListo)], ['msConApiEnCurso', pick(runs, (r) => r.sesion.navegacion[pass][route].red.msConApiEnCurso)], ['api', pick(runs, (r) => r.sesion.navegacion[pass][route].red.api)], ['jsKB', pick(runs, (r) => r.sesion.navegacion[pass][route].red.jsKB)], ['tbt', pick(runs, (r) => r.sesion.navegacion[pass][route].tbt)]])
    }
    s.interacciones = Object.fromEntries(Object.keys(runs[0].sesion.interacciones).map((k) => [k, pick(runs, (r) => r.sesion.interacciones[k])]))
    s.heapMB = runs.map((r) => r.sesion.heapMBTrasCiclos)
    s.login = runs[0].login ? { msHastaDashboard: runs[0].login.msHastaDashboard, api: runs[0].login.red.api, msConApiEnCurso: runs[0].login.red.msConApiEnCurso, tbt: runs[0].login.tbt } : null
    s.apiDuplicadas = [...new Set(runs.flatMap((r) => Object.values(r.sesion.navegacion.primera).flatMap((n) => n.red.apiDuplicadas)))]
  }
  const file = outputPath(`rendimiento-${label}.json`)
  fs.writeFileSync(file, JSON.stringify({ ...raw, resumen: summary }, null, 1))
  console.log(JSON.stringify(summary, null, 1))
  console.log(`Guardado en ${file}`)
})().catch((error) => { console.error(error); process.exit(1) })
