import { z } from 'zod'
import { apiClient } from '../../services/apiClient'
import { CLINIC_TIME_ZONE } from '../agenda/clinicHours'

// Etapa 7.1 · notificaciones clínicas del backend 3a383c2 (NotificacionClinicaController, rol doctora o asistente).
// GET /notificaciones → { data: las 50 más recientes, no_leidas: total de no leídas en el servidor (puede ser > 50) }.
// PUT /notificaciones/{id}/leida → { data }. No hay marcado masivo, eliminación ni preferencias por cuenta: las
// notificaciones son de la clínica (compartidas entre doctora y asistente), no de cada usuario.
// Las crea el consumidor en cola NotificarDoctoraSolicitudDeCita cuando un paciente solicita una cita; si el paciente
// cancela la solicitud pendiente, el backend borra la notificación. No hay canal WebSocket (BROADCAST_CONNECTION=log).
const notificationSchema = z.object({
  id: z.string().min(1),
  paciente_id: z.string().nullable(),
  cita_id: z.string().nullable(),
  evento_id: z.string().nullable().optional(),
  tipo: z.string(),
  titulo: z.string(),
  mensaje: z.string(),
  leida_en: z.string().nullable(),
  created_at: z.string(),
})
const listSchema = z.object({ data: z.array(notificationSchema), no_leidas: z.number().int().nonnegative() })

export type ClinicNotification = z.infer<typeof notificationSchema>
export type ClinicNotifications = z.infer<typeof listSchema>

/** Cada cuánto se consulta mientras la pestaña está visible (además de al recuperar el foco). */
export const NOTIFICATIONS_POLL_MS = 60_000

function requireApiBaseUrl() {
  if (!apiClient.defaults.baseURL) throw new Error('VITE_API_BASE_URL is not configured')
}

export async function getClinicNotifications(signal?: AbortSignal): Promise<ClinicNotifications> {
  requireApiBaseUrl()
  const { data } = await apiClient.get<unknown>('/notificaciones', signal ? { signal } : undefined)
  return listSchema.parse(data)
}

export async function markNotificationRead(id: string): Promise<ClinicNotification> {
  requireApiBaseUrl()
  const { data } = await apiClient.put<unknown>(`/notificaciones/${encodeURIComponent(id)}/leida`)
  return z.object({ data: notificationSchema }).refine((response) => response.data.id === id, { message: 'La notificación no coincide' }).parse(data).data
}

const absolute = new Intl.DateTimeFormat('es-EC', { timeZone: CLINIC_TIME_ZONE, day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const relative = new Intl.RelativeTimeFormat('es', { numeric: 'auto' })

/** «hace 5 minutos», «ayer»… y la fecha completa en la zona del consultorio. */
export function notificationTime(value: string, now: Date = new Date()): { label: string; full: string } {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return { label: 'Fecha no disponible', full: 'Fecha no disponible' }
  const seconds = Math.round((date.getTime() - now.getTime()) / 1000)
  const abs = Math.abs(seconds)
  const label = abs < 60 ? 'hace un momento'
    : abs < 3600 ? relative.format(Math.round(seconds / 60), 'minute')
      : abs < 86400 ? relative.format(Math.round(seconds / 3600), 'hour')
        : abs < 604800 ? relative.format(Math.round(seconds / 86400), 'day')
          : absolute.format(date)
  return { label, full: absolute.format(date) }
}
