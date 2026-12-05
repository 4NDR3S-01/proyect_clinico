// Justificación reproducible de los plazos de Vitest (Etapa 6.5). Ejecuta la suite completa:
//   node scripts/vitest-carga.cjs <reposo|carga> <originales|actuales> [salida.json] [procesos=24]
// - carga: N procesos de Node ocupando la CPU durante toda la ejecución (se detienen al terminar).
// - originales: testTimeout 5000 ms y asyncUtilTimeout 1000 ms (valores previos a la Etapa 6.5).
// - actuales: los de vite.config.ts (15000 ms) y src/test/setup.ts (5000 ms).
// Imprime aprobadas/total, la prueba más lenta y cada fallo con su primera línea, clasificado en
// «plazo» (tiempo agotado o findBy/waitFor sin encontrar) o «aserción» (cualquier otro: posible defecto real).
const { fork, spawnSync } = require('child_process')
const fs = require('fs')
const os = require('os')
const path = require('path')

if (process.argv[2] === '--hijo') { for (;;) Math.sqrt(Math.random()) }

const [mode = 'reposo', limits = 'actuales', outArg, procArg] = process.argv.slice(2)
if (!['reposo', 'carga'].includes(mode) || !['originales', 'actuales'].includes(limits)) {
  console.error('Uso: node scripts/vitest-carga.cjs <reposo|carga> <originales|actuales> [salida.json] [procesos=24]')
  process.exit(2)
}
const root = path.resolve(__dirname, '..')
const out = path.resolve(outArg ?? path.join(os.tmpdir(), `vitest-${mode}-${limits}.json`))
// --solo-resumir: no ejecuta la suite; vuelve a clasificar un informe ya generado con este script.
const summarizeOnly = process.argv.includes('--solo-resumir')
const loadProcesses = mode === 'carga' ? Number((summarizeOnly ? undefined : procArg) ?? 24) : 0
const workers = summarizeOnly ? [] : Array.from({ length: loadProcesses }, () => fork(__filename, ['--hijo'], { stdio: 'ignore' }))
const stop = () => workers.forEach((w) => w.kill())
process.on('exit', stop)

const args = [path.join(root, 'node_modules', 'vitest', 'vitest.mjs'), 'run', '--reporter=json', `--outputFile=${out}`]
const env = { ...process.env }
if (limits === 'originales') { args.push('--testTimeout=5000'); env.VITEST_ASYNC_UTIL_TIMEOUT = '1000' }
const started = Date.now()
if (!summarizeOnly) spawnSync(process.execPath, args, { cwd: root, env, stdio: ['ignore', 'ignore', 'inherit'] })
stop()

/**
 * Fallo por plazo: un mensaje de tiempo agotado, o la línea que falla es un waitFor/findBy (al agotar su plazo,
 * waitFor relanza la última aserción, así que el mensaje por sí solo parece una aserción).
 */
function isTimeoutFailure(message) {
  if (/timed out|Unable to find/i.test(message)) return true
  const at = message.match(/([A-Za-z]:[\\/][^\s:]+\.test\.tsx?|\/[^\s:]+\.test\.tsx?):(\d+):\d+/)
  if (!at || !fs.existsSync(at[1])) return false
  const line = fs.readFileSync(at[1], 'utf8').split(/\r?\n/)[Number(at[2]) - 1] ?? ''
  return /waitFor\(|findBy|findAllBy/.test(line)
}

const report = JSON.parse(fs.readFileSync(out, 'utf8'))
const tests = report.testResults.flatMap((file) => file.assertionResults.map((a) => ({ ...a, file: path.relative(root, file.name) })))
const slowest = tests.reduce((a, b) => ((b.duration ?? 0) > (a.duration ?? 0) ? b : a), tests[0])
const failures = tests.filter((t) => t.status === 'failed').map((t) => {
  const first = (t.failureMessages[0] ?? '').split('\n')[0]
  const kind = isTimeoutFailure(t.failureMessages.join('\n')) ? 'plazo' : 'aserción'
  return { kind, test: `${t.file} > ${t.title}`, ms: Math.round(t.duration ?? 0), first: first.slice(0, 160) }
})
const summary = { modo: mode, plazos: limits, procesosCarga: loadProcesses, nucleos: os.cpus().length, aprobadas: report.numPassedTests, total: report.numTotalTests, fallidas: report.numFailedTests, segundos: Math.round(((summarizeOnly ? Math.max(...report.testResults.map((f) => f.endTime)) : Date.now()) - (summarizeOnly ? report.startTime : started)) / 1000), pruebaMasLentaMs: Math.round(slowest?.duration ?? 0), pruebaMasLenta: slowest ? `${slowest.file} > ${slowest.title}` : null, fallosPorPlazo: failures.filter((f) => f.kind === 'plazo').length, fallosPorAsercion: failures.filter((f) => f.kind === 'aserción').length, fallos: failures, informe: out }
fs.writeFileSync(out.replace(/\.json$/, '.resumen.json'), JSON.stringify(summary, null, 2))
console.log(JSON.stringify({ ...summary, fallos: failures.slice(0, 15) }, null, 2))
process.exit(report.numFailedTests ? 1 : 0)
