// Etapa 7 · Autocomprobación de la barrera de red de lib.cjs (sin escrituras y sin salir del equipo).
// Uso: E2E_BASE_URL=http://127.0.0.1:4181 [E2E_BROWSER_CHANNEL=…] node e2e/barrera-red.cjs [archivo.json]
// Comprueba en el navegador elegido que:
// 1. la sonda confirma que el frontend servido envía la API a E2E_API_URL (lo hace launch() antes de devolver el navegador);
// 2. la API local responde desde la página;
// 3. las peticiones y WebSockets a destinos no locales fallan en el proxy de bloqueo y quedan registradas.
// Los destinos de prueba no pertenecen a ningún servicio real: aunque la barrera fallara, no llegarían a nadie.
// Con el proxy activo el navegador ni siquiera resuelve el DNS.
const { API, BASE, CHANNEL, blockedRequests, launch, outputPath, recorder } = require('./lib.cjs')

const rec = recorder(outputPath(process.argv[2] ?? `barrera-red-${CHANNEL}.json`))
// .invalid: dominio reservado (RFC 6761). 192.0.2.1: TEST-NET-1 (RFC 5737), no enrutable en Internet.
// (Un subdominio de .localhost no sirve: Chromium lo resuelve a 127.0.0.1 y lo trata como local.)
const EXTERNAL = ['https://destino-externo.invalid/api/user', 'http://192.0.2.1/']

async function main() {
  let browser
  try { browser = await launch() } catch (error) {
    rec.check('Sonda del destino efectivo de la API', false, error.message)
    rec.save({ intentosBloqueados: blockedRequests })
    return
  }
  rec.check('Sonda: el frontend servido envía la verificación de sesión a la API local', true, `${API}/user`)
  const before = blockedRequests.length
  const context = await browser.newContext()
  const page = await context.newPage()
  const failed = []
  page.on('requestfailed', (request) => failed.push({ url: request.url(), error: request.failure()?.errorText }))
  await page.goto(`${BASE}/acceso`)
  const local = await page.evaluate(async (url) => (await fetch(url, { headers: { Accept: 'application/json' } })).status, `${API}/user`)
  rec.check('La API local responde desde la página (401 sin sesión)', local === 401, local)
  for (const url of EXTERNAL) {
    const outcome = await page.evaluate(async (target) => { try { await fetch(target, { mode: 'no-cors' }); return 'respondió' } catch (error) { return `bloqueada: ${error.name}` } }, url)
    rec.check(`Petición a ${new URL(url).host} bloqueada`, outcome.startsWith('bloqueada'), outcome)
  }
  const ws = await page.evaluate(() => new Promise((resolve) => { const socket = new WebSocket('wss://destino-externo.invalid/socket'); socket.onopen = () => resolve('abierto'); socket.onerror = () => resolve('error'); setTimeout(() => resolve('sin respuesta'), 8000) }))
  rec.check('WebSocket a un destino externo no se abre', ws !== 'abierto', ws)
  await page.waitForTimeout(500)
  const recorded = blockedRequests.slice(before).map((b) => b.url)
  rec.check('La barrera registra cada intento no local', EXTERNAL.every((url) => recorded.some((r) => r.startsWith(url))) && recorded.some((r) => r.startsWith('wss://destino-externo.invalid')), recorded)
  rec.check('Los fallos los produce el proxy de bloqueo', failed.filter((f) => EXTERNAL.some((u) => f.url.startsWith(u))).length >= EXTERNAL.length, failed)
  await browser.close()
  // Los intentos de esta autocomprobación son intencionados: se guardan como evidencia y no cuentan como fuga.
  const evidence = blockedRequests.splice(0)
  process.exitCode = 0
  rec.save({ navegador: CHANNEL, intentosBloqueadosEsperados: evidence, fallosDeRed: failed })
}

main().catch((error) => { console.error(error); process.exit(1) })
