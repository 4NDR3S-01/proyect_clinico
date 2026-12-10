import { z } from 'zod'
import { apiClient } from '../../services/apiClient'

const agendaEntrySchema = z.object({
  id: z.string(), nombre_reserva: z.string().nullable().optional(), paciente_id: z.string().nullable(), fecha: z.string().nullable(),
  hora_inicio: z.string().nullable(), hora_fin: z.string().nullable(),
  tipo: z.enum(['personal', 'cita_medica']), descripcion: z.string().nullable(),
  estado: z.enum(['pendiente', 'programada', 'cancelada', 'completada']).nullable(),
  diagnostico: z.string().nullable(), tratamiento: z.string().nullable(), observacion: z.string().nullable(),
  paciente: z.object({ codigo_paciente: z.string(), nombres: z.string() }).nullable(),
  // Servicio del catálogo vinculado a la cita: de él salen la duración, la actividad y el precio.
  servicio_id: z.string().nullable().optional(),
  // Recepción: hora de llegada del paciente e inasistencia (la cita queda cancelada con esta marca).
  llegada_en: z.string().nullable().optional(),
  no_asistio: z.boolean().nullable().optional(),
  servicio: z.object({ id: z.string(), nombre: z.string(), precio: z.string().nullable(), duracion_minutos: z.number().nullable() }).nullable().optional(),
})
const listSchema = z.object({ data: z.array(agendaEntrySchema) })
const messageSchema = z.object({ message: z.string() })
const appointmentSummarySchema = z.object({
  data: z.object({
    cita: z.object({
      id: z.string().min(1), fecha: z.iso.date(), hora_inicio: z.string().regex(/^\d{2}:\d{2}(?::\d{2})?$/),
      hora_fin: z.string().regex(/^\d{2}:\d{2}(?::\d{2})?$/), estado: z.string().min(1), descripcion: z.string().nullable(),
    }),
    paciente: z.object({ codigo_paciente: z.string().min(1), nombres: z.string().min(1) }),
  }).nullable(),
})

export type AgendaEntry = z.infer<typeof agendaEntrySchema>
export type AppointmentSummary = NonNullable<z.infer<typeof appointmentSummarySchema>['data']>
export type AgendaSlot = { fecha: string; hora_inicio: string; hora_fin: string; servicio_id?: string | null }
export type PersonalEntryPayload = AgendaSlot & { descripcion: string }
export type MedicalAppointmentPayload = AgendaSlot & { descripcion: string | null; servicio_id?: string | null } & ({ codigo_paciente: string; nombre_reserva?: never } | { nombre_reserva: string; codigo_paciente?: never })
export type AgendaUpdatePayload = Partial<AgendaSlot & { descripcion: string | null; servicio_id: string | null }>
export type ClinicalDataPayload = { diagnostico: string; tratamiento: string; observacion: string | null }
export type CompleteAppointmentPayload = { actividad: string; precio: number }
/** Atender en un solo paso: datos clínicos (solo paciente registrado), servicio y cobro. */
export type AttendAppointmentPayload = CompleteAppointmentPayload & { servicio_id: string | null; diagnostico?: string; tratamiento?: string; observacion?: string | null }

function requireApiBaseUrl() {
  if (!apiClient.defaults.baseURL) throw new Error('VITE_API_BASE_URL is not configured')
}

export async function getAgendaMonth(mes: number, anio: number, signal?: AbortSignal): Promise<AgendaEntry[]> {
  requireApiBaseUrl()
  const { data } = await apiClient.get<unknown>('/agenda', { params: { mes, anio }, ...(signal ? { signal } : {}) })
  return listSchema.parse(data).data
}

// Pantalla de citas médicas: listado paginado por el servidor (20 por página), ordenado por horario.
// 'por_atender' = programadas; las completadas y canceladas no se borran, se consultan en su propia vista.
export type MedicalView = 'por_atender' | 'completada' | 'cancelada'
export type MedicalAppointmentsParams = { vista: MedicalView; mes: number; anio: number; fecha?: string; buscar?: string; page?: number }
const medicalAppointmentsSchema = z.object({
  data: z.array(agendaEntrySchema),
  current_page: z.number(), last_page: z.number(), per_page: z.number(), total: z.number(),
  conteos: z.object({ por_atender: z.number(), completada: z.number(), cancelada: z.number() }),
  dias: z.array(z.string()),
})
export type MedicalAppointmentsResult = z.infer<typeof medicalAppointmentsSchema>
export async function getMedicalAppointments(params: MedicalAppointmentsParams, signal?: AbortSignal): Promise<MedicalAppointmentsResult> {
  requireApiBaseUrl()
  const { data } = await apiClient.get<unknown>('/agenda/citas-medicas', { params, ...(signal ? { signal } : {}) })
  return medicalAppointmentsSchema.parse(data)
}

export async function getPendingRequests(signal?: AbortSignal): Promise<AgendaEntry[]> {
  requireApiBaseUrl()
  const { data } = await apiClient.get<unknown>('/agenda', { params: { estado: 'pendiente' }, ...(signal ? { signal } : {}) })
  return listSchema.parse(data).data
}

export async function getAppointmentSummary(id: string, signal?: AbortSignal): Promise<AppointmentSummary | null> {
  if (import.meta.env.VITE_ENABLE_ACADEMIC_ORCHESTRATION !== 'true') throw new Error('La orquestación académica está deshabilitada.')
  requireApiBaseUrl()
  const { data } = await apiClient.get<unknown>(`/resumen-cita/${encodeURIComponent(id)}`, signal ? { signal } : undefined)
  return appointmentSummarySchema.refine((response) => response.data === null || response.data.cita.id === id, { message: 'El ID de la cita no coincide' }).parse(data).data
}

async function post(path: string, values: PersonalEntryPayload | MedicalAppointmentPayload): Promise<string> {
  requireApiBaseUrl()
  const { data } = await apiClient.post<unknown>(path, values)
  return messageSchema.parse(data).message
}

async function put(path: string, values?: { presente: boolean } | AgendaSlot | AgendaUpdatePayload | ClinicalDataPayload | CompleteAppointmentPayload | AttendAppointmentPayload): Promise<string> {
  requireApiBaseUrl()
  const { data } = values === undefined ? await apiClient.put<unknown>(path) : await apiClient.put<unknown>(path, values)
  return messageSchema.parse(data).message
}

export const createPersonalEntry = (values: PersonalEntryPayload) => post('/agenda/personal', values)
export const createMedicalAppointment = (values: MedicalAppointmentPayload) => post('/agenda/cita-medica', values)
export const programRequest = (id: string, values: AgendaSlot) => put(`/agenda/solicitud/${encodeURIComponent(id)}/programar`, values)
export const updateAgendaEntry = (id: string, values: AgendaUpdatePayload) => put(`/agenda/${encodeURIComponent(id)}`, values)
export const cancelAppointment = (id: string) => put(`/agenda/${encodeURIComponent(id)}/cancelar`)
export const registerArrival = (id: string, presente = true) => put(`/agenda/${encodeURIComponent(id)}/llegada`, { presente })
export const markNoShow = (id: string) => put(`/agenda/${encodeURIComponent(id)}/no-asistio`)
export const completeAppointment = (id: string, values: CompleteAppointmentPayload) => put(`/agenda/${encodeURIComponent(id)}/completar`, values)
export const attendAppointment = (id: string, values: AttendAppointmentPayload) => put(`/agenda/${encodeURIComponent(id)}/atender`, values)
export async function registerClinicalData(id: string, values: ClinicalDataPayload): Promise<string> {
  requireApiBaseUrl()
  const { data } = await apiClient.put<unknown>(`/agenda/${encodeURIComponent(id)}/datos-clinicos`, values)
  return z.object({ message: z.string(), data: agendaEntrySchema }).parse(data).message
}
export async function deleteAgendaEntry(id: string): Promise<string> {
  requireApiBaseUrl()
  const { data } = await apiClient.delete<unknown>(`/agenda/${encodeURIComponent(id)}`)
  return messageSchema.parse(data).message
}

const agendaPatientSchema = z.union([
  z.object({ id: z.string(), codigo_paciente: z.string(), nombres: z.string(), cedula: z.string().nullable(), registrado: z.literal(true) }),
  z.object({ id: z.null(), codigo_paciente: z.null(), cedula: z.null(), nombre_reserva: z.string(), registrado: z.literal(false) }),
])
export type AgendaPatient = { id: string | null; codigo_paciente: string | null; nombres?: string; nombre_reserva?: string; registrado?: boolean; [key: string]: unknown }
// tipo: 'paciente' (solo registrados) o 'reserva' (solo nombres sin registro). Sin tipo, el backend devuelve ambos.
export async function searchAgendaPatients(params: { buscar?: string; tipo?: 'paciente' | 'reserva' } = {}, signal?: AbortSignal): Promise<{ data: AgendaPatient[]; [key: string]: unknown }> {
  requireApiBaseUrl()
  const { data } = await apiClient.get<unknown>('/pacientes', { params: { agenda: 1, ...params }, ...(signal ? { signal } : {}) })
  return z.object({ data: z.array(agendaPatientSchema) }).parse(data)
}

