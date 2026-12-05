import { z } from 'zod'
import { apiClient } from '../../services/apiClient'
import { paginatedSchema, type Page } from '../../services/pagination'

// Etapa 7.1 · GET /reportes/cierres del backend 3a383c2 (ReporteController::cierres → CierreCajaService::listar).
// Solo la doctora. Los cierres los genera el comando programado `caja:cerrar` (cada hora, minuto 5) para los períodos
// TERMINADOS; no hay endpoint de cierre manual. CajaObserver los RECALCULA si se modifica una actividad o un egreso de
// un período ya cerrado: no son inmutables. Sin filtro de período el listado mezcla días, semanas, meses y años
// (ordenado por `desde` descendente) que se superponen: sus importes nunca deben sumarse entre sí.
export type ClosurePeriod = 'dia' | 'semana' | 'mes' | 'anio'
export const CLOSURE_PERIODS: { value: ClosurePeriod | 'todos'; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'dia', label: 'Diarios' },
  { value: 'semana', label: 'Semanales' },
  { value: 'mes', label: 'Mensuales' },
  { value: 'anio', label: 'Anuales' },
]
export const closurePeriodLabel: Record<ClosurePeriod, string> = { dia: 'Día', semana: 'Semana', mes: 'Mes', anio: 'Año' }
export const CLOSURES_PER_PAGE = 20

const amount = z.union([z.string(), z.number()]).transform(String).refine((value) => Number.isFinite(Number(value)), 'Importe no numérico')
const closureSchema = z.object({
  id: z.string().min(1),
  periodo: z.enum(['dia', 'semana', 'mes', 'anio']),
  desde: z.string().regex(/^\d{4}-\d{2}-\d{2}/).transform((value) => value.slice(0, 10)),
  hasta: z.string().regex(/^\d{4}-\d{2}-\d{2}/).transform((value) => value.slice(0, 10)),
  ingresos: amount,
  egresos: amount,
  saldo: amount,
  cantidad_actividades: z.number().int().nonnegative(),
  cerrado_en: z.string().nullable(),
  updated_at: z.string().nullable().optional(),
})
export type CashClosure = z.infer<typeof closureSchema>

export async function getCashClosures(params: { periodo?: ClosurePeriod; page: number; per_page?: number }, signal?: AbortSignal): Promise<Page<CashClosure>> {
  if (!apiClient.defaults.baseURL) throw new Error('VITE_API_BASE_URL is not configured')
  const query = { ...(params.periodo ? { periodo: params.periodo } : {}), page: params.page, per_page: params.per_page ?? CLOSURES_PER_PAGE }
  const { data } = await apiClient.get<unknown>('/reportes/cierres', { params: query, ...(signal ? { signal } : {}) })
  return paginatedSchema(closureSchema).parse(data)
}
