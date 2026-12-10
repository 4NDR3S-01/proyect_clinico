import { useState } from 'react'
import { useClinicalQuery } from '../../services/clinicalQuery'
import { blocksSchedule } from './agendaDisplay'
import { getAgendaMonth, type AgendaEntry } from './agendaService'

export type DaySchedule =
  | { status: 'idle' }
  | { status: 'not-loaded'; request: () => void }
  | { status: 'loading' }
  | { status: 'unavailable'; request: () => void }
  | { status: 'ready'; slots: AgendaEntry[] }

/**
 * Horarios que ocupan agenda en `date` (YYYY-MM-DD). Reutiliza la caché del mes (misma clave que Agenda y
 * Citas médicas, endpoint existente `GET /agenda?mes&anio`). Si el mes de la fecha no está cargado (p. ej. al
 * reprogramar hacia otro mes) no consulta por su cuenta: devuelve `not-loaded` con `request()` para leerlo bajo
 * demanda. Sin datos válidos nunca devuelve una lista vacía, para no afirmar que el día está libre.
 */
export function useDaySchedule(date: string, ignoreId?: string): DaySchedule {
  const valid = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(date)
  const year = valid ? Number(date.slice(0, 4)) : 0
  const month = valid ? Number(date.slice(5, 7)) : 0
  const monthKey = `${year}-${month}`
  const [requested, setRequested] = useState<string | null>(null)
  const query = useClinicalQuery(['agenda', month, year], (signal) => getAgendaMonth(month, year, signal), { enabled: valid && requested === monthKey })
  if (!valid) return { status: 'idle' }
  if (query.data) {
    const slots = query.data
      .filter((entry) => entry.fecha?.slice(0, 10) === date && entry.id !== ignoreId && blocksSchedule(entry))
      .sort((a, b) => (a.hora_inicio ?? '').localeCompare(b.hora_inicio ?? ''))
    return { status: 'ready', slots }
  }
  if (query.isError) return { status: 'unavailable', request: () => { void query.refetch() } }
  if (requested === monthKey) return { status: 'loading' }
  return { status: 'not-loaded', request: () => setRequested(monthKey) }
}
