import type { Activity } from '../activities/activityService'
import type { Evidence } from '../evidence/evidenceService'
import type { ClinicalAppointment } from './patientAppointments'

const two = (value: number) => String(value).padStart(2, '0')
/** Fecha local `YYYY-MM-DD` (misma convención que Agenda). */
export const localDateKey = (date = new Date()) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
const sortKey = (record: { fecha: string | null; hora_inicio?: string | null }) => `${record.fecha?.slice(0, 10) ?? ''} ${record.hora_inicio?.slice(0, 5) ?? ''}`

/** Citas próximas: programadas o pendientes desde hoy, de la más cercana a la más lejana. */
export function upcomingAppointments(records: ClinicalAppointment[], today: string): ClinicalAppointment[] {
  return records
    .filter((record) => record.fecha && record.fecha.slice(0, 10) >= today && (record.estado === 'programada' || record.estado === 'pendiente'))
    .sort((a, b) => sortKey(a).localeCompare(sortKey(b)))
}

/** Consultas realizadas: citas completadas, de la más reciente a la más antigua. */
export function completedAppointments(records: ClinicalAppointment[]): ClinicalAppointment[] {
  return records.filter((record) => record.estado === 'completada').sort((a, b) => sortKey(b).localeCompare(sortKey(a)))
}

/** Registros con diagnóstico o tratamiento escrito (los vacíos no cuentan). */
export function clinicalNotes(records: ClinicalAppointment[], field: 'diagnostico' | 'tratamiento'): ClinicalAppointment[] {
  return records.filter((record) => Boolean(record[field]?.trim())).sort((a, b) => sortKey(b).localeCompare(sortKey(a)))
}

export type TimelineEvent = {
  id: string
  date: string | null
  time: string | null
  kind: 'cita' | 'actividad' | 'evidencia'
  title: string
  detail: string | null
  status?: ClinicalAppointment['estado']
}

const evidenceLabels: Record<Evidence['tipo'], string> = { caso_clinico: 'Caso clínico', rx: 'Radiografía', documento: 'Documento' }

/**
 * Línea de tiempo con los registros existentes (citas médicas, actividades y evidencias), sin crear datos nuevos.
 * Una cita y la actividad que se generó al completarla se muestran como dos hechos distintos, tal como constan.
 */
export function buildTimeline(sources: { appointments?: ClinicalAppointment[]; activities?: Activity[]; evidence?: Evidence[] }): TimelineEvent[] {
  const events: TimelineEvent[] = [
    ...(sources.appointments ?? []).map((record): TimelineEvent => ({
      id: `cita-${record.id}`, date: record.fecha?.slice(0, 10) ?? null, time: record.hora_inicio?.slice(0, 5) ?? null, kind: 'cita',
      title: record.estado === 'completada' ? 'Consulta realizada' : record.estado === 'cancelada' ? 'Cita cancelada' : record.estado === 'pendiente' ? 'Solicitud de cita' : 'Cita programada',
      detail: record.diagnostico?.trim() ? `Diagnóstico: ${record.diagnostico.trim()}` : record.tratamiento?.trim() ? `Tratamiento: ${record.tratamiento.trim()}` : null,
      status: record.estado ?? null,
    })),
    ...(sources.activities ?? []).map((activity): TimelineEvent => ({ id: `actividad-${activity.id}`, date: activity.fecha.slice(0, 10), time: null, kind: 'actividad', title: activity.actividad, detail: null })),
    ...(sources.evidence ?? []).map((record): TimelineEvent => ({ id: `evidencia-${record.id}`, date: record.fecha.slice(0, 10), time: null, kind: 'evidencia', title: `${evidenceLabels[record.tipo]} registrada`, detail: record.descripcion?.trim() || null })),
  ]
  return events.sort((a, b) => `${b.date ?? ''} ${b.time ?? ''}`.localeCompare(`${a.date ?? ''} ${a.time ?? ''}`) || a.id.localeCompare(b.id))
}

export function evidenceCounts(records: Evidence[]): { tipo: Evidence['tipo']; label: string; count: number }[] {
  return (Object.keys(evidenceLabels) as Evidence['tipo'][]).map((tipo) => ({ tipo, label: evidenceLabels[tipo], count: records.filter((record) => record.tipo === tipo).length })).filter((item) => item.count)
}
