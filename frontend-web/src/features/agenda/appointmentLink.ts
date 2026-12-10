import type { AgendaEntry } from './agendaService'

// Enlace a una cita concreta en «Citas médicas»: la pantalla abre su detalle al llegar.
export type AppointmentFocus = { id: string; fecha: string | null }

export function appointmentLinkState(entry: Pick<AgendaEntry, 'id' | 'fecha'>): { cita: AppointmentFocus } {
  return { cita: { id: entry.id, fecha: entry.fecha ?? null } }
}

export function readAppointmentFocus(state: unknown): AppointmentFocus | null {
  const cita = (state as { cita?: { id?: unknown; fecha?: unknown } } | null)?.cita
  if (!cita || typeof cita.id !== 'string') return null
  return { id: cita.id, fecha: typeof cita.fecha === 'string' ? cita.fecha : null }
}
