// Utilidades comunes de las pruebas E2E. Solo para un backend AISLADO con base de datos DESECHABLE.
const fs = require('fs')
const path = require('path')
const { execFileSync } = require('child_process')

const BASE = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:5180'
const API = process.env.E2E_API_URL ?? 'http://127.0.0.1:8010/api'
const PASSWORD = process.env.QA_PASSWORD
const CHANNEL = process.env.E2E_BROWSER_CHANNEL ?? 'chrome'
const LOCAL_URL = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?(\/|$)/
const LOCAL_HOST = ['127.0.0.1', 'localhost', '::1']
const DISPOSABLE_DB = /(e2e|qa|desechable|prueba|test)/i
const REPO_ROOT = path.resolve(__dirname, '..', '..')
const MARKER_FILE = 'e2e-desechable.txt'
const MARKER_TABLE = 'e2e_entorno_desechable'

function readEnv(file) {
  const env = {}
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (match) env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2')
  }
  return env
}

/** Comprobaciones estáticas del backend aislado (sin red). Devuelve su .env ya validado. */
function inspectBackend() {
  const fail = (message) => { throw new Error(`E2E bloqueado: ${message}`) }
  if (!LOCAL_URL.test(BASE) || !LOCAL_URL.test(API)) fail(`E2E_BASE_URL y E2E_API_URL deben ser locales (recibido ${BASE} y ${API}).`)
  if (!PASSWORD) fail('define QA_PASSWORD con la contraseña ficticia del entorno aislado.')
  const dir = process.env.E2E_BACKEND_DIR
  if (!dir) fail('define E2E_BACKEND_DIR con la carpeta del backend aislado (copia desechable de backend-api).')
  const backend = path.resolve(dir)
  const relative = path.relative(REPO_ROOT, backend)
  if (!relative.startsWith('..') && !path.isAbsolute(relative)) fail('E2E_BACKEND_DIR está dentro del repositorio; usa una copia aislada fuera de él.')
  const envFile = path.join(backend, '.env')
  if (!fs.existsSync(envFile)) fail(`no existe ${envFile}.`)
  if (fs.existsSync(path.join(backend, 'bootstrap', 'cache', 'config.php'))) fail('el backend tiene la configuración en caché (bootstrap/cache/config.php); ejecuta «php artisan config:clear» para que su .env sea la fuente verificable.')
  const env = readEnv(envFile)
  if ((env.APP_ENV ?? '').toLowerCase() === 'production') fail('APP_ENV=production.')
  if (env.DB_CONNECTION !== 'pgsql') fail(`DB_CONNECTION debe ser pgsql (recibido ${env.DB_CONNECTION}).`)
  if (!LOCAL_HOST.includes(env.DB_HOST)) fail(`DB_HOST debe ser local (recibido ${env.DB_HOST}).`)
  if (!DISPOSABLE_DB.test(env.DB_DATABASE ?? '')) fail(`el nombre de la base (${env.DB_DATABASE}) no indica que sea desechable (e2e, qa, desechable, prueba o test).`)
  // Servicios externos: las evidencias se guardan en el disco «ftp» y los correos salen por Brevo.
  const filesystems = fs.readFileSync(path.join(backend, 'config', 'filesystems.php'), 'utf8')
  const ftpDisk = filesystems.match(/'ftp'\s*=>\s*\[([\s\S]*?)\]/)?.[1] ?? ''
  if (!/'driver'\s*=>\s*'local'/.test(ftpDisk) && !LOCAL_HOST.includes(env.FTP_HOST ?? '')) fail(`el disco «ftp» de las evidencias apunta a ${env.FTP_HOST || '(sin host)'}; redirígelo a un disco local de la copia (driver local) o a un FTP local.`)
  if ((env.BREVO_API_KEY ?? '').trim()) fail('BREVO_API_KEY tiene valor; vacíala en la copia aislada para que no se envíen correos reales.')
  return { backend, env }
}

function psql(env, sql) {
  const bin = process.env.E2E_PSQL ?? 'psql'
  return execFileSync(bin, ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-h', env.DB_HOST, '-p', env.DB_PORT || '5432', '-U', env.DB_USERNAME, '-d', env.DB_DATABASE, '-c', sql], { env: { ...process.env, PGPASSWORD: env.DB_PASSWORD ?? '', PGOPTIONS: '-c client_min_messages=warning' }, encoding: 'utf8' }).trim()
}

/**
 * Barrera previa a cualquier escritura: además de las comprobaciones estáticas, confirma que
 * (1) la API en ejecución sirve el marcador de ESA carpeta de backend y (2) la base de su .env
 * contiene el mismo marcador. Ambos los crea solo `preparar-entorno.cjs` tras validar el entorno.
 */
async function assertDisposableEnvironment() {
  const { backend, env } = inspectBackend()
  const markerPath = path.join(backend, 'public', MARKER_FILE)
  if (!fs.existsSync(markerPath)) throw new Error('E2E bloqueado: falta el marcador del entorno; ejecuta «npm run e2e:preparar».')
  const token = fs.readFileSync(markerPath, 'utf8').trim()
  const served = await fetch(`${new URL(API).origin}/${MARKER_FILE}`).then((r) => (r.ok ? r.text() : ''), () => '')
  if (served.trim() !== token) throw new Error('E2E bloqueado: la API en ejecución no es la del backend indicado en E2E_BACKEND_DIR (marcador distinto).')
  let dbToken = ''
  try { dbToken = psql(env, `SELECT token FROM public.${MARKER_TABLE} LIMIT 1`) } catch { /* sin tabla marcador */ }
  if (dbToken !== token) throw new Error(`E2E bloqueado: la base ${env.DB_DATABASE} no contiene el marcador del entorno desechable.`)
  return { backend, env, token }
}

async function api(method, url, body, token) {
  const response = await fetch(`${API}${url}`, { method, headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const text = await response.text()
  let data = null
  try { data = JSON.parse(text) } catch { data = text }
  return { status: response.status, data }
}

const tokens = {}
async function apiToken(username) {
  if (tokens[username]) return tokens[username]
  const { status, data } = await api('POST', '/auth/login', { username, password: PASSWORD })
  if (status !== 200) throw new Error(`Login API de ${username} falló: HTTP ${status}`)
  return (tokens[username] = data.access_token)
}

// El backend limita los inicios de sesión por minuto (throttle:auth-login). Ante un 429 real se espera lo que indique
// Retry-After y se repite; cualquier otro resultado se deja ver tal cual (no se ocultan errores del servidor).
async function login(page, username) {
  for (let attempt = 1; ; attempt++) {
    await page.goto(`${BASE}/acceso`)
    await page.getByLabel('Usuario o cédula').fill(username)
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
    const response = page.waitForResponse((r) => r.url().endsWith('/auth/login') && r.request().method() === 'POST', { timeout: 30000 })
    await page.getByRole('button', { name: 'Iniciar sesión' }).click()
    const result = await response
    if (result.status() === 429 && attempt < 3) {
      const seconds = Number(result.headers()['retry-after']) || 60
      console.log(`Límite de inicios de sesión del backend (429): espera de ${seconds} s antes del intento ${attempt + 1}`)
      await page.waitForTimeout((seconds + 1) * 1000)
      continue
    }
    await page.waitForURL((url) => !url.pathname.startsWith('/acceso'))
    return
  }
}

// Reutiliza un token por rol (el backend limita los inicios de sesión por minuto). Solo para vistas que no prueban el login.
async function authenticate(context, username) {
  const token = await apiToken(username)
  await context.addInitScript((value) => { if (!sessionStorage.getItem('clinic.access_token')) sessionStorage.setItem('clinic.access_token', value) }, token)
}

const settle = async (page, ms = 400) => { await page.waitForLoadState('networkidle').catch(() => {}); await page.waitForTimeout(ms) }

/**
 * Barrera de red de los navegadores (Etapa 7, tras el incidente del 02-12-2026 con un build que apuntaba a Render).
 * Tres capas, sin depender de revisar el build a mano:
 * 1. Proxy de bloqueo: todo destino que no sea 127.0.0.1, localhost o [::1] se envía a un proxy inexistente
 *    (E2E_BLOCK_PROXY, por defecto http://127.0.0.1:9) y falla sin salir del equipo. Se aplica al lanzar el
 *    navegador y en cada contexto (también en el WebKit remoto). A diferencia de `context.route`, no desactiva la
 *    caché HTTP, así que no altera las mediciones de rendimiento.
 * 2. Registro: cualquier petición o WebSocket a un destino no local se anota y hace fallar el guion (código 1).
 * 3. Sonda del destino efectivo: antes de devolver el navegador, se carga el frontend con un token ficticio y se
 *    comprueba que la verificación de sesión (GET /user) va exactamente a E2E_API_URL. Si el build apunta a otra
 *    API, el guion se detiene antes de cualquier operación.
 */
const BLOCK_PROXY = process.env.E2E_BLOCK_PROXY ?? 'http://127.0.0.1:9'
const PROXY = { server: BLOCK_PROXY, bypass: '127.0.0.1,localhost,[::1]' }
const INTERNAL_SCHEMES = ['data:', 'blob:', 'about:', 'chrome-error:', 'chrome:', 'edge:', 'devtools:', 'moz-extension:', 'resource:', 'chrome-extension:']
const blockedRequests = []

function isLocalTarget(url) {
  try {
    const { protocol, hostname } = new URL(url)
    if (INTERNAL_SCHEMES.includes(protocol)) return true
    return LOCAL_HOST.includes(hostname.replace(/^\[|\]$/g, ''))
  } catch { return false }
}

function recordBlocked(url, kind) {
  blockedRequests.push({ url, kind })
  console.error(`BARRERA DE RED: intento de ${kind} a un destino no local, bloqueado → ${url}`)
  process.exitCode = 1
}

process.on('exit', () => {
  if (!blockedRequests.length) return
  console.error(`BARRERA DE RED: ${blockedRequests.length} intento(s) a destinos no locales; el guion se marca como fallido.`)
  process.exitCode = 1
})

function guardContext(context) {
  context.on('request', (request) => { if (!isLocalTarget(request.url())) recordBlocked(request.url(), request.resourceType()) })
  context.on('page', (page) => page.on('websocket', (ws) => { if (!isLocalTarget(ws.url())) recordBlocked(ws.url(), 'websocket') }))
  return context
}

function guardBrowser(browser) {
  const newContext = browser.newContext.bind(browser)
  browser.newContext = async (options = {}) => guardContext(await newContext({ ...options, proxy: PROXY }))
  browser.newPage = async (options = {}) => {
    const context = await browser.newContext(options)
    const page = await context.newPage()
    page.once('close', () => { context.close().catch(() => {}) })
    return page
  }
  return browser
}

/** Capa 3: comprueba a qué API envía realmente las peticiones el frontend servido en E2E_BASE_URL. */
async function probeApiTarget(browser) {
  const context = await browser.newContext()
  try {
    await context.addInitScript(() => { sessionStorage.setItem('clinic.access_token', 'sonda-e2e-sin-valor') })
    const page = await context.newPage()
    const sessionCheck = page.waitForRequest((request) => /\/user$/.test(request.url().split('?')[0]), { timeout: 30_000 })
    await page.goto(`${BASE}/`).catch(() => {})
    const target = (await sessionCheck.catch(() => null))?.url().split('?')[0]
    // Destino no local: no hace falta esperar más; la petición ya falló en el proxy de bloqueo.
    const expected = `${API.replace(/\/$/, '')}/user`
    if (target !== expected) throw new Error(`E2E bloqueado: el frontend de ${BASE} envía la verificación de sesión a ${target ?? '(ninguna petición)'} en lugar de ${expected}. Reconstruye con «npm run build:e2e» (fija VITE_API_BASE_URL local).`)
    return target
  } finally { await context.close().catch(() => {}) }
}

/**
 * E2E_BROWSER_CHANNEL: chrome (por defecto), msedge, chromium (Chromium de Playwright), firefox o webkit
 * (motor de Safari en Playwright; no equivale a Safari real). El navegador devuelto ya tiene la barrera de red.
 */
async function launch() {
  const playwright = require('playwright')
  // E2E_BROWSER_WS: servidor de Playwright remoto (p. ej., WebKit de Linux en el contenedor oficial cuando el
  // sistema anfitrión no permite ejecutar el binario de Windows). El proxy se aplica entonces por contexto.
  const browser = process.env.E2E_BROWSER_WS
    ? await playwright[ENGINE].connect(process.env.E2E_BROWSER_WS)
    : CHANNEL === 'firefox' || CHANNEL === 'webkit'
      ? await playwright[CHANNEL].launch({ proxy: PROXY })
      : await playwright.chromium.launch({ proxy: PROXY, ...(CHANNEL === 'chromium' ? {} : { channel: CHANNEL }) })
  guardBrowser(browser)
  if (process.env.E2E_SKIP_API_PROBE !== '1') {
    try { await probeApiTarget(browser) } catch (error) { await browser.close().catch(() => {}); throw error }
  }
  return browser
}

/** Motor en uso: algunas comprobaciones (PDF de page.pdf, CDP) solo existen en Chromium. */
const ENGINE = CHANNEL === 'firefox' || CHANNEL === 'webkit' ? CHANNEL : 'chromium'

function recorder(file) {
  const results = []
  return {
    results,
    check(name, ok, detail) { results.push({ name, ok: Boolean(ok), ...(detail === undefined ? {} : { detail }) }); console.log(`${ok ? 'OK ' : 'FALLO'} ${name}${ok || detail === undefined ? '' : ` → ${JSON.stringify(detail).slice(0, 200)}`}`) },
    save(extra = {}) {
      fs.mkdirSync(path.dirname(file), { recursive: true })
      const passed = results.filter((r) => r.ok).length
      fs.writeFileSync(file, JSON.stringify({ fecha: new Date().toISOString(), base: BASE, api: API, total: results.length, aprobadas: passed, results, barreraRed: { proxy: BLOCK_PROXY, intentosBloqueados: blockedRequests }, ...extra }, null, 2))
      console.log(`\n${passed}/${results.length} comprobaciones aprobadas → ${file}`)
      // Cualquier comprobación fallida (o ninguna) termina con código 1, aunque el guion no llame a process.exit.
      if (passed !== results.length || results.length === 0 || blockedRequests.length) process.exitCode = 1
      return passed === results.length && results.length > 0 && !blockedRequests.length
    },
  }
}

async function runAxe(page) {
  const source = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')
  await page.addScriptTag({ content: source })
  return page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map((v) => ({ id: v.id, nodes: v.nodes.length, target: v.nodes[0]?.target?.join(' ') })))
}

const outputPath = (name) => path.resolve(process.env.E2E_OUTPUT_DIR ?? path.join(__dirname, '..', 'e2e-resultados'), name)

module.exports = { BASE, API, CHANNEL, ENGINE, LOCAL_URL, isLocalTarget, blockedRequests, probeApiTarget, MARKER_FILE, MARKER_TABLE, inspectBackend, psql, assertDisposableEnvironment, api, apiToken, authenticate, login, settle, launch, recorder, runAxe, outputPath }
