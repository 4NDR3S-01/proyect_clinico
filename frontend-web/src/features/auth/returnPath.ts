import type { UserRole } from './authService'
import { canAccessArea, type RestrictedArea } from './roleAccess'

/** Estado de navegación con el que se llega a /acceso tras una sesión expirada. */
export type ReturnState = { from: string }

const PUBLIC_PATHS = new Set(['/acceso', '/login', '/inicio', '/recuperar-contrasena'])
const AREA_BY_SEGMENT: Record<string, RestrictedArea> = {
  agenda: 'agenda',
  'citas-medicas': 'agenda',
  actividades: 'actividades',
  caja: 'caja',
  pacientes: 'pacientes',
  reportes: 'reportes',
  usuarios: 'usuarios',
  configuracion: 'configuracion',
  servicios: 'servicios',
}
const ORIGIN = 'http://clinica.invalid'

export function returnStateFor(location: { pathname: string; search: string; hash: string }): ReturnState {
  return { from: `${location.pathname}${location.search}${location.hash}` }
}

/**
 * Ruta interna a la que se puede volver después de iniciar sesión. Rechaza URLs absolutas,
 * rutas protocol-relative ("//host"), barras invertidas, páginas públicas y áreas para las
 * que el rol autenticado no tiene permiso; en esos casos se vuelve al Dashboard.
 */
export function resolveReturnPath(state: unknown, role: UserRole | undefined): string {
  const from = typeof state === 'object' && state !== null ? (state as { from?: unknown }).from : undefined
  if (typeof from !== 'string' || from.length > 2048 || !from.startsWith('/') || from.startsWith('//') || from.includes('\\') || [...from].some((char) => char.charCodeAt(0) < 32)) return '/'
  let url: URL
  try {
    url = new URL(from, ORIGIN)
  } catch {
    return '/'
  }
  if (url.origin !== ORIGIN || PUBLIC_PATHS.has(url.pathname)) return '/'
  const segment = url.pathname.split('/')[1] ?? ''
  if (segment === '') return '/'
  const area = AREA_BY_SEGMENT[segment]
  if (!area || !canAccessArea(role, area)) return '/'
  return `${url.pathname}${url.search}${url.hash}`
}
