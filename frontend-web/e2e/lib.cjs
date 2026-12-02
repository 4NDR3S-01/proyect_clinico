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

async function login(page, username) {
  await page.goto(`${BASE}/acceso`)
  await page.getByLabel('Usuario o cédula').fill(username)
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Iniciar sesión' }).click()
  await page.waitForURL((url) => !url.pathname.startsWith('/acceso'))
}

// Reutiliza un token por rol (el backend limita los inicios de sesión por minuto). Solo para vistas que no prueban el login.
async function authenticate(context, username) {
  const token = await apiToken(username)
  await context.addInitScript((value) => { if (!sessionStorage.getItem('clinic.access_token')) sessionStorage.setItem('clinic.access_token', value) }, token)
}

const settle = async (page, ms = 400) => { await page.waitForLoadState('networkidle').catch(() => {}); await page.waitForTimeout(ms) }

/**
 * E2E_BROWSER_CHANNEL: chrome (por defecto), msedge, chromium (Chromium de Playwright), firefox o webkit
 * (motor de Safari en Playwright; no equivale a Safari real).
 */
function launch() {
  const playwright = require('playwright')
  // E2E_BROWSER_WS: servidor de Playwright remoto (p. ej., WebKit de Linux en el contenedor oficial cuando el
  // sistema anfitrión no permite ejecutar el binario de Windows).
  if (process.env.E2E_BROWSER_WS) return playwright[ENGINE].connect(process.env.E2E_BROWSER_WS)
  if (CHANNEL === 'firefox' || CHANNEL === 'webkit') return playwright[CHANNEL].launch()
  return playwright.chromium.launch(CHANNEL === 'chromium' ? {} : { channel: CHANNEL })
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
      fs.writeFileSync(file, JSON.stringify({ fecha: new Date().toISOString(), base: BASE, api: API, total: results.length, aprobadas: passed, results, ...extra }, null, 2))
      console.log(`\n${passed}/${results.length} comprobaciones aprobadas → ${file}`)
      // Cualquier comprobación fallida (o ninguna) termina con código 1, aunque el guion no llame a process.exit.
      if (passed !== results.length || results.length === 0) process.exitCode = 1
      return passed === results.length && results.length > 0
    },
  }
}

async function runAxe(page) {
  const source = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')
  await page.addScriptTag({ content: source })
  return page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map((v) => ({ id: v.id, nodes: v.nodes.length, target: v.nodes[0]?.target?.join(' ') })))
}

const outputPath = (name) => path.resolve(process.env.E2E_OUTPUT_DIR ?? path.join(__dirname, '..', 'e2e-resultados'), name)

module.exports = { BASE, API, CHANNEL, ENGINE, MARKER_FILE, MARKER_TABLE, inspectBackend, psql, assertDisposableEnvironment, api, apiToken, authenticate, login, settle, launch, recorder, runAxe, outputPath }
