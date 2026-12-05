// Etapa 6 · Comparación antes/después de varias mediciones de rendimiento.perf.cjs (mismo navegador y condiciones).
// Uso: node e2e/comparar-rendimiento.cjs antes-1.json,antes-2.json despues-1.json,despues-2.json [salida.json]
// Junta todas las repeticiones de cada lado y, por métrica, da la mediana, el intervalo [mín, máx] y el cambio.
// «significativa»: cambio ≥ 10 % (o ≥ 1 kB en tamaños) y los intervalos de ambos lados no se solapan.
// Lo demás se declara «dentro del margen» de variabilidad. Valores menores son mejores en todas las métricas.
const fs = require('fs')
const path = require('path')

const [beforeArg, afterArg, outArg] = process.argv.slice(2)
if (!beforeArg || !afterArg) { console.error('Uso: node e2e/comparar-rendimiento.cjs <antes.json[,…]> <despues.json[,…]> [salida.json]'); process.exit(2) }
const load = (list) => list.split(',').map((file) => JSON.parse(fs.readFileSync(path.resolve(file), 'utf8')))
const before = load(beforeArg)
const after = load(afterArg)

const PAGES = { inicioPublico: 'Portada', acceso: 'Acceso', dashboardRecarga: 'Dashboard (recarga)', expedienteRecarga: 'Expediente (recarga)' }
const LOAD_METRICS = [['lcp', 'LCP ms'], ['fcp', 'FCP ms'], ['msHastaListo', 'listo ms'], ['tbt', 'TBT ms'], ['red.totalKB', 'transferencia kB'], ['red.jsKB', 'JS kB'], ['red.cssKB', 'CSS kB'], ['red.imgKB', 'imágenes kB'], ['red.peticiones', 'peticiones'], ['red.api', 'llamadas API']]
const get = (object, key) => key.split('.').reduce((value, part) => value?.[part], object)

function metrics(file, profile) {
  const out = {}
  const push = (key, value) => { if (typeof value === 'number') (out[key] ??= []).push(value) }
  for (const run of file.perfiles[profile] ?? []) {
    for (const [page, label] of Object.entries(PAGES)) for (const phase of ['fria', 'caliente']) for (const [key, name] of LOAD_METRICS) push(`${label} · ${phase} · ${name}`, get(run[page]?.[phase], key))
    for (const pass of ['primera', 'segunda']) for (const [route, nav] of Object.entries(run.sesion?.navegacion?.[pass] ?? {})) {
      push(`Navegación ${pass} vez · ${route} · listo ms`, nav.msHastaListo)
      push(`Navegación ${pass} vez · ${route} · llamadas API`, nav.red?.api)
    }
    for (const [key, value] of Object.entries(run.sesion?.interacciones ?? {})) push(`Interacción · ${key}`, value)
    if (run.login) { push('Acceso → Dashboard · ms', run.login.msHastaDashboard); push('Acceso → Dashboard · llamadas API', run.login.red?.api) }
  }
  return out
}

const median = (values) => { const v = [...values].sort((a, b) => a - b); return v.length ? (v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2) : null }
const round = (n) => (n === null ? null : Math.round(n * 10) / 10)

const report = { antes: before.map((f) => f.fecha), despues: after.map((f) => f.fecha), navegador: [...new Set([...before, ...after].map((f) => f.navegador))], perfiles: {} }
for (const profile of Object.keys(before[0].perfiles)) {
  const a = {}; const b = {}
  for (const file of before) for (const [k, v] of Object.entries(metrics(file, profile))) (a[k] ??= []).push(...v)
  for (const file of after) for (const [k, v] of Object.entries(metrics(file, profile))) (b[k] ??= []).push(...v)
  const rows = []
  for (const key of Object.keys(a)) {
    if (!b[key]?.length) continue
    const ma = median(a[key]); const mb = median(b[key])
    const change = ma ? ((mb - ma) / ma) * 100 : 0
    const sizeMetric = / kB$/.test(key)
    const big = Math.abs(change) >= 10 && (!sizeMetric || Math.abs(mb - ma) >= 1)
    const disjoint = Math.max(...b[key]) < Math.min(...a[key]) || Math.min(...b[key]) > Math.max(...a[key])
    const verdict = big && disjoint ? (mb < ma ? 'mejora significativa' : 'empeora (significativo)') : 'dentro del margen'
    rows.push({ metrica: key, n: [a[key].length, b[key].length], antes: round(ma), antesRango: [round(Math.min(...a[key])), round(Math.max(...a[key]))], despues: round(mb), despuesRango: [round(Math.min(...b[key])), round(Math.max(...b[key]))], cambioPct: round(change), veredicto: verdict })
  }
  const dup = (files) => [...new Set(files.flatMap((f) => f.resumen?.[profile]?.apiDuplicadas ?? []))]
  report.perfiles[profile] = { filas: rows, apiDuplicadasAntes: dup(before), apiDuplicadasDespues: dup(after) }
}

if (outArg) fs.writeFileSync(path.resolve(outArg), JSON.stringify(report, null, 1))
for (const [profile, data] of Object.entries(report.perfiles)) {
  console.log(`\n### ${profile}\n\n| Métrica | Antes (mediana [mín–máx]) | Después | Cambio | Veredicto |\n|---|---|---|---|---|`)
  for (const r of data.filas) console.log(`| ${r.metrica} | ${r.antes} [${r.antesRango.join('–')}] | ${r.despues} [${r.despuesRango.join('–')}] | ${r.cambioPct > 0 ? '+' : ''}${r.cambioPct} % | ${r.veredicto} |`)
  console.log(`\nPeticiones API duplicadas en la primera navegación: antes ${JSON.stringify(data.apiDuplicadasAntes)}, después ${JSON.stringify(data.apiDuplicadasDespues)}`)
}
