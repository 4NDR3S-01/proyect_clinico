import { z } from 'zod'
import { apiClient } from '../../services/apiClient'

/** Cita médica de un paciente tal como la devuelve `GET /agenda?tipo=cita_medica` (solo la doctora). */
const clinicalAppointmentSchema = z.object({
  id: z.string().min(1), paciente_id: z.string().nullable(), tipo: z.enum(['personal', 'cita_medica']),
  fecha: z.string().nullable(), diagnostico: z.string().nullable(), tratamiento: z.string().nullable(), observacion: z.string().nullable(),
  hora_inicio: z.string().nullable().optional(),
  hora_fin: z.string().nullable().optional(),
  estado: z.enum(['pendiente', 'programada', 'cancelada', 'completada']).nullable().optional(),
})
export type ClinicalAppointment = z.infer<typeof clinicalAppointmentSchema>

/** Clave de caché compartida por Diagnósticos y Resumen: una sola consulta para ambas vistas. */
export const patientAppointmentsKey = (patientId: string) => ['agenda', 'patient-clinical-appointments', patientId] as const

export async function getPatientClinicalAppointments(patientId: string, signal: AbortSignal): Promise<ClinicalAppointment[]> {
  z.uuid().parse(patientId)
  if (!apiClient.defaults.baseURL) throw new Error('API no configurada')
  const { data } = await apiClient.get<unknown>('/agenda', { params: { tipo: 'cita_medica' }, signal })
  return z.object({ data: z.array(clinicalAppointmentSchema) }).parse(data).data
    .filter((record) => record.tipo === 'cita_medica' && record.paciente_id === patientId)
    .sort((a, b) => `${b.fecha ?? ''} ${b.hora_inicio ?? ''}`.localeCompare(`${a.fecha ?? ''} ${a.hora_inicio ?? ''}`))
}
