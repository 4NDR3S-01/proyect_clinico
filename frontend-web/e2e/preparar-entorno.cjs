// Prepara el backend AISLADO para las E2E. Solo actúa tras validar que el entorno es local y desechable.
// 1) Marca la carpeta del backend y su base con el mismo token (barrera de lib.cjs).
// 2) Marca como verificados los correos de las cuentas ficticias (el seeder deja a la doctora sin verificar, FUN-02).
// 3) Crea la cuenta ficticia «asistente» si no existe. Uso: npm run e2e:preparar
const crypto = require('crypto')
const fs = require('fs')
const path = require('path')
const { MARKER_FILE, MARKER_TABLE, inspectBackend, psql, assertDisposableEnvironment, api, apiToken } = require('./lib.cjs')

async function main() {
  const { backend, env } = inspectBackend()
  const token = crypto.randomUUID()
  const searchPath = (env.DB_SEARCH_PATH || 'public').replace(/[^a-z0-9_,]/gi, '')
  psql(env, `CREATE TABLE IF NOT EXISTS public.${MARKER_TABLE} (token text NOT NULL, creado timestamptz NOT NULL DEFAULT now()); TRUNCATE public.${MARKER_TABLE}; INSERT INTO public.${MARKER_TABLE} (token) VALUES ('${token}');`)
  fs.writeFileSync(path.join(backend, 'public', MARKER_FILE), token)
  await assertDisposableEnvironment()
  psql(env, `SET search_path TO ${searchPath}; UPDATE users SET email_verified_at = now() WHERE email_verified_at IS NULL;`)
  const doctora = await apiToken('doctora')
  const { data } = await api('GET', '/usuarios/asistentes', null, doctora)
  const list = Array.isArray(data) ? data : data?.data ?? []
  if (!list.some((user) => user.username === 'asistente')) {
    const created = await api('POST', '/usuarios/asistentes', { name: 'Asistente Ficticia', email: 'asistente.ficticia@example.test', username: 'asistente', password: process.env.QA_PASSWORD }, doctora)
    if (created.status >= 300) throw new Error(`No se pudo crear la asistente ficticia: HTTP ${created.status}`)
    psql(env, `SET search_path TO ${searchPath}; UPDATE users SET email_verified_at = now() WHERE email_verified_at IS NULL;`)
  }
  console.log(`Entorno desechable verificado: base ${env.DB_DATABASE} en ${env.DB_HOST}:${env.DB_PORT}; marcador listo; cuentas ficticias doctora y asistente disponibles.`)
}

main().catch((error) => { console.error(error.message); process.exit(1) })
