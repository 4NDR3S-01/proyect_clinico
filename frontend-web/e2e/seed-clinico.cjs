// Datos clínicos 100 % ficticios para el expediente: historial, odontograma y una evidencia PNG.
// Usa el paciente que ya tiene citas médicas con diagnóstico en el backend aislado. Idempotente.
// Uso: npm run e2e:seed-clinico
const { API, assertDisposableEnvironment, api, apiToken } = require('./lib.cjs')

// PNG válido de 1×1 px (sin datos reales).
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

async function clinicalPatient(token) {
  const { data } = await api('GET', '/agenda?tipo=cita_medica', null, token)
  const record = data.data.find((item) => item.paciente_id && item.diagnostico)
  if (!record) throw new Error('No hay citas médicas con diagnóstico en el entorno aislado.')
  return record.paciente_id
}

async function main() {
  await assertDisposableEnvironment()
  const token = await apiToken('doctora')
  const patientId = await clinicalPatient(token)
  const history = await api('GET', `/historiales-clinicos/paciente/${patientId}`, null, token)
  if (history.status === 404) {
    const created = await api('POST', '/historiales-clinicos', { paciente_id: patientId, sexo: 'Femenino', lugar_nacimiento: 'Guayaquil, Guayas', antecedentes_enfermedades: 'Hipertensión arterial controlada (dato ficticio).\nAlergia a la penicilina (dato ficticio).', cirugias: 'Apendicectomía en 2015 (dato ficticio).', medicacion_actual: null }, token)
    if (created.status !== 201 && created.status !== 200) throw new Error(`POST historial respondió HTTP ${created.status}`)
  }
  const chart = await api('GET', `/odontogramas/paciente/${patientId}`, null, token)
  if (!chart.data.odontograma) {
    const teeth = { 16: { condition: 'caries', note: 'Caries oclusal (ficticia)' }, 26: { condition: 'restauracion', note: '' }, 36: { condition: 'pendiente', note: '' }, 48: { condition: 'ausente', note: '' }, 11: { condition: 'sano', note: '' } }
    const saved = await api('PUT', `/odontogramas/paciente/${patientId}`, { datos: { frontend_web_v1: { teeth } } }, token)
    if (saved.status !== 200 && saved.status !== 201) throw new Error(`PUT odontograma respondió HTTP ${saved.status}`)
  }
  const evidence = await api('GET', `/evidencias-clinicas/paciente/${patientId}`, null, token)
  if (!evidence.data.data.length) {
    const body = new FormData()
    body.append('paciente_id', patientId)
    body.append('tipo', 'rx')
    body.append('descripcion', 'Radiografía periapical ficticia')
    body.append('archivo', new Blob([PNG], { type: 'image/png' }), 'radiografia-ficticia.png')
    const response = await fetch(`${API}/evidencias-clinicas`, { method: 'POST', headers: { Accept: 'application/json', Authorization: `Bearer ${token}` }, body })
    if (!response.ok) throw new Error(`POST evidencia respondió HTTP ${response.status}`)
  }
  console.log(`Paciente clínico ficticio: ${patientId}`)
}

main().catch((error) => { console.error(error.message); process.exit(1) })
