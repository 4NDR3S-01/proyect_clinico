// Crea pacientes 100 % ficticios en el backend aislado para probar paginación y búsqueda.
// Idempotente: una cédula ya registrada responde 422 y se omite. Uso: npm run e2e:seed -- [cantidad]
const { assertDisposableEnvironment, api, apiToken } = require('./lib.cjs')

const nombres = ['Elena', 'Tomás', 'Renata', 'Joaquín', 'Isabel', 'Martín', 'Camila', 'Diego', 'Paula', 'Bruno', 'Abril', 'Hugo', 'Daniela', 'Emilio', 'Julia', 'Samuel', 'Noelia', 'Iván', 'Clara', 'Gael', 'Lorena', 'Óscar']
const apellidos = ['Ficticia Andrade', 'Prueba Benítez', 'Demo Cevallos', 'Ejemplo Durán', 'Simulada Espinoza', 'Ensayo Franco']

async function main() {
  await assertDisposableEnvironment()
  const count = Number(process.argv[2] ?? 20)
  const token = await apiToken('doctora')
  let created = 0
  for (let index = 0; index < count; index += 1) {
    const n = String(index + 1).padStart(2, '0')
    const payload = { nombres: `${nombres[index % nombres.length]} ${apellidos[index % apellidos.length]}`, cedula: `09100000${n}`, telefono: index % 4 === 0 ? null : `09910000${n}`, direccion: index % 3 === 0 ? null : `Calle Ficticia ${index + 1}`, fecha_nacimiento: index % 5 === 0 ? null : `19${70 + (index % 30)}-0${1 + (index % 9)}-1${index % 9}` }
    const { status } = await api('POST', '/pacientes', payload, token)
    if (status === 201 || status === 200) created += 1
    else if (status !== 422) throw new Error(`POST /pacientes respondió HTTP ${status}`)
  }
  const { data } = await api('GET', '/pacientes', null, token)
  console.log(`Creados ${created}; total en el backend aislado: ${data.total}`)
}

main().catch((error) => { console.error(error.message); process.exit(1) })
