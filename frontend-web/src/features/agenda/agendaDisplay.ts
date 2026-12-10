import type { AgendaEntry } from './agendaService'

/** Utilidades de presentación compartidas por Agenda y Citas médicas (sin lógica de negocio). */
export type EntryTone = 'scheduled' | 'completed' | 'cancelled' | 'pending' | 'personal'

const weekdayFormatter = new Intl.DateTimeFormat('es-EC', { weekday: 'long', timeZone: 'UTC' })

/** Día de la semana de una fecha `YYYY-MM-DD`, interpretada sin desfase horario. */
export function weekdayOf(value: string): string {
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`)
  return Number.isNaN(date.getTime()) ? '' : weekdayFormatter.format(date)
}

/** Tono visual de un registro: el color nunca es el único portador del significado. */
export function entryTone(entry: Pick<AgendaEntry, 'tipo' | 'estado'>): EntryTone {
  if (entry.tipo === 'personal') return 'personal'
  if (entry.estado === 'completada') return 'completed'
  if (entry.estado === 'cancelada') return 'cancelled'
  if (entry.estado === 'pendiente') return 'pending'
  return 'scheduled'
}

/** Duración en minutos entre dos horas `HH:MM`; null si el rango no es válido. */
export function durationMinutes(start?: string | null, end?: string | null): number | null {
  if (!start || !end) return null
  const [sh, sm] = start.slice(0, 5).split(':').map(Number)
  const [eh, em] = end.slice(0, 5).split(':').map(Number)
  const minutes = eh * 60 + em - (sh * 60 + sm)
  return Number.isFinite(minutes) && minutes > 0 ? minutes : null
}

export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return hours ? `${hours} h${rest ? ` ${rest} min` : ''}` : `${rest} min`
}

/** Iniciales para el avatar del paciente (máximo dos letras). */
export function initialsOf(name?: string | null): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  return (parts.length > 1 ? `${parts[0][0]}${parts[1][0]}` : parts[0]?.slice(0, 2) ?? '?').toLocaleUpperCase('es-EC')
}

export type MonthSummary = { scheduled: number; completed: number; cancelled: number; personal: number }

export function summarizeEntries(entries: AgendaEntry[]): MonthSummary {
  return entries.reduce<MonthSummary>((summary, entry) => {
    const tone = entryTone(entry)
    if (tone === 'personal') summary.personal += 1
    else if (tone === 'completed') summary.completed += 1
    else if (tone === 'cancelled') summary.cancelled += 1
    else if (tone === 'scheduled') summary.scheduled += 1
    return summary
  }, { scheduled: 0, completed: 0, cancelled: 0, personal: 0 })
}

/** Registros que ocupan horario (la base de datos excluye solapamientos solo para estos). */
export function blocksSchedule(entry: Pick<AgendaEntry, 'tipo' | 'estado'>): boolean {
  return entry.tipo === 'personal' || entry.estado === 'programada' || entry.estado === 'completada'
}

/** Rango horario `HH:MM–HH:MM` de un registro. */
export const timeRange = (entry: Pick<AgendaEntry, 'hora_inicio' | 'hora_fin'>) => `${entry.hora_inicio?.slice(0, 5) ?? '--:--'}–${entry.hora_fin?.slice(0, 5) ?? '--:--'}`

/** Suma minutos a una hora «HH:mm». Devuelve null si el resultado pasa de medianoche. */
export function addMinutes(time: string, minutes: number): string | null {
  const [hours, mins] = time.split(':').map(Number)
  if (!Number.isFinite(hours) || !Number.isFinite(mins)) return null
  const total = hours * 60 + mins + minutes
  if (total >= 24 * 60) return null
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}
