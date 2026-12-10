import { isAxiosError } from 'axios'
import { formatDate } from '../../utils/displayFormat'
import type { Activity, ActivityFilters, ActivityPeriod } from './activityService'

export type PeriodKind = ActivityPeriod['periodo']

export function activityErrorMessage(error: unknown): string {
  if (isAxiosError(error)) {
    if (!error.response) return 'No fue posible comunicarse con el servidor.'
    if ([403, 404, 409, 422].includes(error.response.status)) {
      const data = error.response.data as { message?: unknown; errors?: Record<string, unknown> } | undefined
      const fieldError = data?.errors && Object.values(data.errors).flat().find((value): value is string => typeof value === 'string' && Boolean(value.trim()))
      if (fieldError) return fieldError
      const message = data?.message
      if (typeof message === 'string' && message.trim()) return message
    }
  }
  return 'No fue posible completar la operación. Inténtalo de nuevo.'
}

export function periodParams(kind: PeriodKind, date: string, month: string, year: string, code: string): { list: ActivityFilters; total: ActivityPeriod } {
  const anio = Number(year)
  const mes = Number(month)
  const total: ActivityPeriod = kind === 'dia' || kind === 'semana' ? { periodo: kind, fecha: date } : kind === 'mes' ? { periodo: 'mes', mes, anio } : { periodo: 'anio', anio }
  const list: ActivityFilters = kind === 'dia' ? { fecha: date } : kind === 'semana' ? { semana: date } : kind === 'mes' ? { mes, anio } : { anio }
  if (code.trim()) list.codigo_paciente = code.trim()
  return { list, total }
}

export function periodLabel(period: ActivityPeriod): string {
  if ('fecha' in period) return period.periodo === 'dia' ? formatDate(period.fecha) : `semana del ${formatDate(period.fecha)}`
  if (period.periodo === 'anio') return String(period.anio)
  const month = new Intl.DateTimeFormat('es-EC', { month: 'long' }).format(new Date(period.anio, Number(period.mes) - 1, 1))
  return `${month} de ${period.anio}`
}

export function activityName(record: Activity): string {
  return record.paciente?.nombres || record.agenda?.nombre_reserva || 'Sin paciente registrado'
}

/** Iniciales para identificar visualmente al paciente (sin datos inventados: «—» cuando no hay paciente). */
export function activityInitials(record: Activity): string {
  const name = record.paciente?.nombres || record.agenda?.nombre_reserva
  if (!name) return '—'
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toLocaleUpperCase('es') ?? '').join('')
}
