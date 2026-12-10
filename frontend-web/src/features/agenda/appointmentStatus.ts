import type { StatusTone } from '../../components/ui/StatusBadge'
import type { AgendaEntry } from './agendaService'

export type AppointmentStatus = NonNullable<AgendaEntry['estado']>

/** Etiquetas y tonos únicos para el estado de las citas (Dashboard y Citas médicas). */
export const appointmentStatusLabels: Record<AppointmentStatus, string> = {
  pendiente: 'Pendiente', programada: 'Programada', cancelada: 'Cancelada', completada: 'Completada',
}

export const appointmentStatusTones: Record<AppointmentStatus, StatusTone> = {
  pendiente: 'pending', programada: 'ready', cancelada: 'cancelled', completada: 'completed',
}

type StatusSource = Pick<AgendaEntry, 'estado' | 'llegada_en' | 'no_asistio'>

/** Estado que ve el personal: añade «En espera» (el paciente ya llegó) y «No asistió». */
export function appointmentStatusLabel(entry: StatusSource): string | null {
  if (!entry.estado) return null
  if (entry.estado === 'programada' && entry.llegada_en) return 'En espera'
  if (entry.estado === 'cancelada' && entry.no_asistio) return 'No asistió'
  return appointmentStatusLabels[entry.estado]
}

export function appointmentStatusTone(entry: StatusSource): StatusTone | null {
  if (!entry.estado) return null
  if (entry.estado === 'programada' && entry.llegada_en) return 'warning'
  return appointmentStatusTones[entry.estado]
}

/** Hora local (HH:MM) en que se registró la llegada. */
export function arrivalTime(entry: Pick<AgendaEntry, 'llegada_en'>): string | null {
  if (!entry.llegada_en) return null
  const date = new Date(entry.llegada_en)
  return Number.isNaN(date.getTime()) ? null : `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

/** La cita ya empezó (o es de un día anterior): se puede cerrar como inasistencia. */
export function hasStarted(entry: Pick<AgendaEntry, 'fecha' | 'hora_inicio'>, now = new Date()): boolean {
  if (!entry.fecha || !entry.hora_inicio) return false
  const start = new Date(`${entry.fecha}T${entry.hora_inicio.slice(0, 5)}:00`)
  return !Number.isNaN(start.getTime()) && start.getTime() <= now.getTime()
}

export function isToday(entry: Pick<AgendaEntry, 'fecha'>, now = new Date()): boolean {
  return entry.fecha === `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}
