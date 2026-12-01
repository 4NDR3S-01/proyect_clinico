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
