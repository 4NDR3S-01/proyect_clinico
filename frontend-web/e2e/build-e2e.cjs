// Build de producción para E2E y mediciones, siempre contra la API LOCAL, con verificación automática del resultado.
//   node e2e/build-e2e.cjs [carpeta]                    → construye en <carpeta> (por defecto dist-e2e) y verifica
//   node e2e/build-e2e.cjs [carpeta] --solo-verificar   → solo verifica un build existente
// Falla (código 1) si la carpeta contiene alguna URL no local declarada en los .env* de frontend-web
// (incluidas las comentadas, p. ej. Render) o si no contiene la API local esperada.
const fs = require('fs')
const path = require('path')
const { execFileSync } = require('child_process')

const ROOT = path.resolve(__dirname, '..')
const LOCAL_URL = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?(\/|$)/
const API = process.env.E2E_API_URL ?? 'http://127.0.0.1:8010/api'
const args = process.argv.slice(2)
const verifyOnly = args.includes('--solo-verificar')
const outDir = path.resolve(ROOT, args.find((a) => !a.startsWith('--')) ?? 'dist-e2e')

if (!LOCAL_URL.test(API)) { console.error(`E2E_API_URL debe ser local (recibido ${API}).`); process.exit(1) }

if (!verifyOnly) {
  // Las variables del proceso tienen prioridad sobre .env y .env.local en Vite.
  execFileSync(process.execPath, [path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '--outDir', outDir, '--emptyOutDir'], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, VITE_API_BASE_URL: API } })
}

// Hosts remotos que podrían colarse en el build: los declarados en cualquier .env* (activos o comentados).
const remoteHosts = new Set(['onrender.com'])
for (const file of fs.readdirSync(ROOT).filter((f) => f.startsWith('.env'))) {
  for (const match of fs.readFileSync(path.join(ROOT, file), 'utf8').matchAll(/https?:\/\/[^\s'"#]+/g)) {
    if (LOCAL_URL.test(match[0])) continue
    try { remoteHosts.add(new URL(match[0]).host) } catch { /* ejemplo no válido en un comentario */ }
  }
}

const files = []
const walk = (dir) => { for (const entry of fs.readdirSync(dir, { withFileTypes: true })) { const full = path.join(dir, entry.name); if (entry.isDirectory()) walk(full); else if (/\.(js|mjs|css|html|json|txt|webmanifest)$/.test(entry.name)) files.push(full) } }
if (!fs.existsSync(outDir)) { console.error(`No existe ${outDir}.`); process.exit(1) }
walk(outDir)

const problems = []
let apiFound = false
for (const file of files) {
  const text = fs.readFileSync(file, 'utf8')
  if (text.includes(API)) apiFound = true
  for (const host of remoteHosts) if (text.includes(host)) problems.push(`${path.relative(ROOT, file)} contiene ${host}`)
}
if (!apiFound) problems.push(`ningún archivo contiene la API local ${API}`)

if (problems.length) {
  console.error(`BUILD NO APTO PARA E2E (${path.relative(ROOT, outDir)}):\n- ${problems.join('\n- ')}`)
  process.exit(1)
}
console.log(`Build apto para E2E: ${path.relative(ROOT, outDir)} → API ${API}; ${files.length} archivos revisados; ${remoteHosts.size} host(s) remoto(s) de .env* ausentes.`)
