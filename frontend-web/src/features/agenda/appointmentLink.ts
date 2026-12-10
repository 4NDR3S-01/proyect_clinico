import type { AgendaEntry } from './agendaService'

// Enlace a una cita concreta en «Citas médicas»: la pantalla abre su detalle al llegar.
// El estado indica en qué vista (por atender, completadas o canceladas) está la cita.
export type AppointmentFocus = { id: string; fecha: string | null; estado?: AgendaEntry['estado'] }

export function appointmentLinkState(entry: Pick<AgendaEntry, 'id' | 'fecha'> & { estado?: AgendaEntry['estado'] }): { cita: AppointmentFocus } {
  return { cita: { id: entry.id, fecha: entry.fecha ?? null, estado: entry.estado ?? null } }
}

const estados = ['pendiente', 'programada', 'cancelada', 'completada'] as const

export function readAppointmentFocus(state: unknown): AppointmentFocus | null {
  const cita = (state as { cita?: { id?: unknown; fecha?: unknown; estado?: unknown } } | null)?.cita
  if (!cita || typeof cita.id !== 'string') return null
  const estado = estados.find((value) => value === cita.estado) ?? null
  return { id: cita.id, fecha: typeof cita.fecha === 'string' ? cita.fecha : null, estado }
}
