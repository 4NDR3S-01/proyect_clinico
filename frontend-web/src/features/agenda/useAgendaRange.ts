import { useEffect, useState } from 'react'
import { markClinicalQueriesStale, useClinicalQuery } from '../../services/clinicalQuery'
import { monthsOf } from './agendaPeriod'
import { getAgendaMonth, type AgendaEntry } from './agendaService'

export type DayStatus = 'loading' | 'error' | 'ready'

export type AgendaRange = {
  /** Registros de los días visibles, sin duplicados (por id). */
  entries: AgendaEntry[]
  /** Estado de la consulta de cada día: un día sin consultar nunca se presenta como libre. */
  status: Record<string, DayStatus>
  fetching: boolean
  /** Vuelve a consultar todos los meses visibles; true si todos respondieron. */
  retry: () => Promise<boolean>
}

/**
 * Registros de una semana o un día con el endpoint existente `GET /agenda?mes&anio`. Si la semana abarca dos
 * meses (o dos años) consulta ambos con la misma clave de caché que la vista mensual, así que nunca se piden dos
 * veces y las invalidaciones existentes (`['agenda']`) siguen funcionando.
 */
export function useAgendaRange(days: string[], enabled: boolean): AgendaRange {
  const months = monthsOf(days)
  const first = months[0]
  const second = months[1] ?? months[0]
  const firstQuery = useClinicalQuery(['agenda', first.month, first.year], (signal) => getAgendaMonth(first.month, first.year, signal), { enabled })
  const secondQuery = useClinicalQuery(['agenda', second.month, second.year], (signal) => getAgendaMonth(second.month, second.year, signal), { enabled: enabled && months.length > 1 })
  const queryFor = (day: string) => (months.length > 1 && day.slice(0, 7) === `${second.year}-${String(second.month).padStart(2, '0')}` ? secondQuery : firstQuery)
  const status: Record<string, DayStatus> = {}
  const unique = new Map<string, AgendaEntry>()
  for (const day of days) {
    const query = queryFor(day)
    status[day] = query.data ? 'ready' : query.isError ? 'error' : 'loading'
    for (const entry of query.data ?? []) if (entry.fecha?.slice(0, 10) === day) unique.set(entry.id, entry)
  }
  return {
    entries: [...unique.values()],
    status,
    fetching: firstQuery.isFetching || (months.length > 1 && secondQuery.isFetching),
    retry: async () => {
      await markClinicalQueriesStale(['agenda'])
      const results = await Promise.all([firstQuery.refetch(), ...(months.length > 1 ? [secondQuery.refetch()] : [])])
      return results.every((result) => result.isSuccess)
    },
  }
}

/** Minutos desde medianoche, actualizados cada minuto (para el indicador de hora actual). */
export function useNowMinutes(): { today: Date; minutes: number } {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  return { today: now, minutes: now.getHours() * 60 + now.getMinutes() }
}
