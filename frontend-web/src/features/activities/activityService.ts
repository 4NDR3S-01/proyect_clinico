import { z } from 'zod'
import { apiClient } from '../../services/apiClient'
import { collectPages, MAX_PER_PAGE, paginatedSchema, type CollectedPages } from '../../services/pagination'

const patientSchema = z.object({ codigo_paciente: z.string(), nombres: z.string() })
const activitySchema = z.object({
  id: z.string(), paciente_id: z.string().nullable(), fecha: z.string(), actividad: z.string(),
  precio: z.union([z.string(), z.number()]), paciente: patientSchema.nullable(),
  agenda_id: z.string().nullable().optional(),
  agenda: z.object({ id: z.string(), nombre_reserva: z.string().nullable().optional() }).nullable().optional(),
})
const messageSchema = z.object({ message: z.string() })

export type Activity = z.infer<typeof activitySchema>
export type ActivityPayload = { codigo_paciente: string; fecha: string; actividad: string; precio: number }
export type ActivityUpdate = Partial<ActivityPayload>
export type ActivityFilters = { fecha?: string; semana?: string; mes?: number; anio?: number; codigo_paciente?: string }
export type ActivityPeriod = { periodo: 'dia' | 'semana'; fecha: string } | { periodo: 'mes'; mes: number; anio: number } | { periodo: 'anio'; anio: number }

function requireApiBaseUrl() {
  if (!apiClient.defaults.baseURL) throw new Error('VITE_API_BASE_URL is not configured')
}

// Etapa 7.1 · backend 3a383c2: GET /actividades es una página de Laravel (20 por defecto, máximo 100) con
// `total_precio`, la suma de TODO el filtro (no solo de la página), que el backend envía como texto decimal.
const activityPageSchema = paginatedSchema(activitySchema).extend({ total_precio: z.union([z.string(), z.number()]).transform(String) })
export type ActivityPage = z.infer<typeof activityPageSchema>
export type ActivityPageParams = ActivityFilters & { page?: number; per_page?: number }

export async function getActivityPage(params: ActivityPageParams = {}, signal?: AbortSignal): Promise<ActivityPage> {
  requireApiBaseUrl()
  const { data } = await apiClient.get<unknown>('/actividades', { params, ...(signal ? { signal } : {}) })
  return activityPageSchema.parse(data)
}

/** Todas las actividades de un filtro, en páginas de 100 y con tope (`complete` indica si llegaron todas). */
export function getAllActivities(params: ActivityFilters, signal?: AbortSignal, maxPages = 10): Promise<CollectedPages<Activity> & { total_precio: string | null }> {
  let totalPrice: string | null = null
  return collectPages(async (page, pageSignal) => {
    const result = await getActivityPage({ ...params, page, per_page: MAX_PER_PAGE }, pageSignal)
    totalPrice = result.total_precio
    return result
  }, { maxPages, signal }).then((collected) => ({ ...collected, total_precio: totalPrice }))
}

export async function getActivityTotal(params: ActivityPeriod, signal?: AbortSignal): Promise<{ periodo: ActivityPeriod['periodo']; total: string }> {
  requireApiBaseUrl()
  const { data } = await apiClient.get<unknown>('/actividades/resumen', { params, ...(signal ? { signal } : {}) })
  return z.object({ periodo: z.enum(['dia', 'semana', 'mes', 'anio']), total: z.string() }).parse(data)
}

export async function lookupPatientByCode(code: string): Promise<z.infer<typeof patientSchema>> {
  requireApiBaseUrl()
  const { data } = await apiClient.get<unknown>(`/actividades/paciente/codigo/${encodeURIComponent(code)}`)
  return z.object({ data: patientSchema }).parse(data).data
}

export async function createActivity(values: ActivityPayload): Promise<string> {
  requireApiBaseUrl()
  const { data } = await apiClient.post<unknown>('/actividades', values)
  return messageSchema.parse(data).message
}

export async function updateActivity(id: string, values: ActivityUpdate): Promise<string> {
  requireApiBaseUrl()
  const { data } = await apiClient.put<unknown>(`/actividades/${encodeURIComponent(id)}`, values)
  return messageSchema.parse(data).message
}

export async function deleteActivity(id: string): Promise<string> {
  requireApiBaseUrl()
  const { data } = await apiClient.delete<unknown>(`/actividades/${encodeURIComponent(id)}`)
  return messageSchema.parse(data).message
}
