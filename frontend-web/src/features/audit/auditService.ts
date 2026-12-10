import { z } from 'zod'
import { apiClient } from '../../services/apiClient'
import { paginatedSchema, type Page } from '../../services/pagination'

const actionSchema = z.object({
  id: z.string(), user_id: z.string().nullable(), usuario: z.string().nullable(), rol: z.string().nullable(),
  modulo: z.string(), accion: z.string(), detalle: z.string().nullable(), visible: z.boolean(), created_at: z.string(),
})
const sessionSchema = z.object({ id: z.string(), user_id: z.string().nullable(), usuario: z.string().nullable(), rol: z.string().nullable(), accion: z.string(), created_at: z.string() })
export type RecordedAction = z.infer<typeof actionSchema>
export type RecordedSession = z.infer<typeof sessionSchema>

function requireApiBaseUrl() {
  if (!apiClient.defaults.baseURL) throw new Error('VITE_API_BASE_URL is not configured')
}

// Etapa 7.1 · backend 3a383c2: acciones y sesiones son páginas de Laravel (antes { acciones } / { sesiones } completos).
// El único filtro del servidor es `fecha`; `page` y `per_page` (máximo 100) recorren el resultado.
export const AUDIT_PER_PAGE = 50
export type AuditPageParams = { fecha?: string; page?: number }
const actionPageSchema = paginatedSchema(actionSchema)
const sessionPageSchema = paginatedSchema(sessionSchema)

function auditParams({ fecha, page = 1 }: AuditPageParams) {
  return { ...(fecha ? { fecha } : {}), page, per_page: AUDIT_PER_PAGE }
}

export async function getRecordedActions(params: AuditPageParams = {}, signal?: AbortSignal): Promise<Page<RecordedAction>> {
  requireApiBaseUrl()
  const { data } = await apiClient.get<unknown>('/configuracion/acciones', { params: auditParams(params), ...(signal ? { signal } : {}) })
  return actionPageSchema.parse(data)
}

export async function getRecordedSessions(params: AuditPageParams = {}, signal?: AbortSignal): Promise<Page<RecordedSession>> {
  requireApiBaseUrl()
  const { data } = await apiClient.get<unknown>('/configuracion/sesiones', { params: auditParams(params), ...(signal ? { signal } : {}) })
  return sessionPageSchema.parse(data)
}

export async function hideRecordedAction(id: string): Promise<string> {
  requireApiBaseUrl()
  const { data } = await apiClient.delete<unknown>(`/configuracion/acciones/${encodeURIComponent(id)}`)
  return z.object({ message: z.string() }).parse(data).message
}
