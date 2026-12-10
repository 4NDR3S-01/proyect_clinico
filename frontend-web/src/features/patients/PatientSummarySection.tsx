import { isAxiosError } from 'axios'
import { AlertTriangle, CalendarClock, CalendarPlus, CheckCircle2, CircleDashed, ClipboardList, FileImage, History, Images, Lock, RefreshCw, Stethoscope, Syringe, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useOutletContext } from 'react-router-dom'
import { buttonClassName } from '../../components/ui/buttonStyles'
import { useClinicalQuery } from '../../services/clinicalQuery'
import { setClinicalViewState } from '../../services/clinicalViewState'
import { formatDate } from '../../utils/displayFormat'
import { getAllActivities } from '../activities/activityService'
import { appointmentStatusLabels, appointmentStatusTones } from '../agenda/appointmentStatus'
import { useAuth } from '../auth/authContext'
import { getClinicalHistoryByPatient } from '../clinical-history/clinicalHistoryService'
import { HISTORY_FIELD_TOTAL, recordedCount } from '../clinical-history/historyDisplay'
import { getPatientEvidence } from '../evidence/evidenceService'
import { conditionOf } from './odontogramDisplay'
import { chartEditable, getOdontogram, toothDrafts } from './odontogramService'
import { getPatientClinicalAppointments, patientAppointmentsKey } from './patientAppointments'
import { missingDataLabel, missingPatientData } from './patientDisplay'
import type { Patient } from './patientService'
import { buildTimeline, clinicalNotes, completedAppointments, evidenceCounts, localDateKey, upcomingAppointments } from './patientSummary'
import './clinical.css'
import './patientSummary.css'

const TIMELINE_STEP = 8
type Query<T> = { data: T | undefined; isError: boolean; isFetching: boolean; refetch: () => unknown }

/** Historia clínica o `null` si aún no se registró (404); otros fallos se muestran como error. */
async function historyOrNull(patientId: string) {
  try { return await getClinicalHistoryByPatient(patientId) } catch (error) {
    if (isAxiosError(error) && error.response?.status === 404) return null
    throw error
  }
}

/** Estado de un bloque: distingue «no disponible para este rol», «error», «cargando» y datos reales. */
function Block<T>({ query, restricted, label, children }: { query: Query<T>; restricted?: boolean; label: string; children: (data: T) => ReactNode }) {
  if (restricted) return <p className="summary-note"><Lock aria-hidden="true" size={14}/>No disponible para tu rol.</p>
  if (query.isError) return <p className="summary-note summary-note-error" role="alert"><AlertTriangle aria-hidden="true" size={14}/>No fue posible consultar {label}. <button className="summary-retry" onClick={() => { void query.refetch() }} type="button"><RefreshCw aria-hidden="true" size={13}/>Reintentar</button></p>
  if (query.data === undefined) return <p className="summary-note" role="status"><span aria-hidden="true" className="admin-spinner"/>Consultando {label}…</p>
  return <>{children(query.data)}</>
}

function Card({ id, title, icon: Icon, action, children, wide = false }: { id: string; title: string; icon: LucideIcon; action?: ReactNode; children: ReactNode; wide?: boolean }) {
  return <section aria-labelledby={id} className={`summary-card admin-surface${wide ? ' summary-card-wide' : ''}`}>
    <div className="summary-card-head"><h2 className="summary-card-title" id={id}><span aria-hidden="true" className="summary-card-icon"><Icon size={16}/></span>{title}</h2>{action}</div>
    {children}
  </section>
}

const timeOf = (value?: string | null) => value?.slice(0, 5) ?? null

/** Resumen del expediente construido solo con APIs existentes y autorizadas para el rol. */
export function PatientSummarySection() {
  const patient = useOutletContext<Patient>()
  const { user } = useAuth()
  const navigate = useNavigate()
  const doctor = user?.role === 'doctora'
  const [visible, setVisible] = useState(TIMELINE_STEP)
  const base = `/pacientes/${encodeURIComponent(patient.id)}`
  const today = localDateKey()

  // Fase 1: lo esencial. Fase 2 (al terminar la 1): el resto, para no lanzar todas las consultas a la vez.
  const appointments = useClinicalQuery(patientAppointmentsKey(patient.id), (signal) => getPatientClinicalAppointments(patient.id, signal), { enabled: doctor })
  const history = useClinicalQuery(['clinical-history', patient.id], () => historyOrNull(patient.id))
  const firstPhaseDone = (!doctor || appointments.data !== undefined || appointments.isError) && (history.data !== undefined || history.isError)
  const activities = useClinicalQuery(['activities', 'patient', patient.codigo_paciente], (signal) => getAllActivities({ codigo_paciente: patient.codigo_paciente }, signal), { enabled: firstPhaseDone })
  const evidence = useClinicalQuery(['evidence', patient.id], (signal) => getPatientEvidence(patient.id, signal), { enabled: firstPhaseDone })
  const odontogram = useClinicalQuery(['odontogram', patient.id], (signal) => getOdontogram(patient.id, signal), { enabled: firstPhaseDone })

  const missing = missingPatientData(patient)
  const openAgendaDay = (date: string) => {
    setClinicalViewState('agenda.view', 'day')
    setClinicalViewState('agenda.month', { year: Number(date.slice(0, 4)), value: Number(date.slice(5, 7)) })
    setClinicalViewState('agenda.date', date)
    setClinicalViewState('agenda.daySelected', true)
    void navigate('/agenda')
  }
  const scheduleForPatient = () => {
    // Solo en memoria: el formulario existente de la Agenda abre con este paciente seleccionado.
    setClinicalViewState('agenda.prefillPatient', { id: patient.id, codigo_paciente: patient.codigo_paciente, nombres: patient.nombres, registrado: true })
    void navigate('/agenda', { state: { dashboardAction: 'programar-cita' } })
  }
  const timelineReady = (!doctor || appointments.data !== undefined) && activities.data !== undefined && evidence.data !== undefined
  const timelineErrors = [doctor && appointments.isError ? 'citas médicas' : null, activities.isError ? 'actividades' : null, evidence.isError ? 'evidencias' : null].filter(Boolean)
  const timeline = buildTimeline({ appointments: appointments.data, activities: activities.data?.items, evidence: evidence.data })
  // Etapa 7.1 · actividades paginadas: si no llegaron todas, la línea de tiempo se declara parcial (nunca como completa).
  const activitiesPartial = activities.data && !activities.data.complete ? activities.data : null

  return <div className="summary-page">
    <div className="summary-toolbar">
      <p className="summary-intro">Vista general con la información registrada en el sistema. No incluye interpretaciones ni alertas automáticas.</p>
      <div className="summary-toolbar-actions">
        {doctor ? <button className={buttonClassName({ variant: 'secondary', size: 'sm' })} onClick={scheduleForPatient} type="button"><CalendarPlus aria-hidden="true" size={15}/>Programar cita</button> : null}
      </div>
    </div>

    <div className="summary-grid">
      <Card icon={ClipboardList} id="summary-records-title" title="Estado del expediente" wide>
        <ul className="summary-status-list">
          <li><StatusIcon ok={!missing.length}/><div><p className="summary-status-name">Datos personales</p><p className="summary-status-text">{missing.length ? `${missingDataLabel(missing)}.` : 'Completos.'}</p></div></li>
          <li><Block label="la historia clínica" query={history}>{(record) => <><StatusIcon ok={Boolean(record) && recordedCount(record!) === HISTORY_FIELD_TOTAL} partial={Boolean(record)}/><div><p className="summary-status-name">Historia clínica</p><p className="summary-status-text">{record ? `Registrada · ${recordedCount(record)} de ${HISTORY_FIELD_TOTAL} campos con información.` : 'No registrada.'}</p></div><Link className="summary-link" to={`${base}/historial`}>Abrir historial</Link></>}</Block></li>
          <li><Block label="el odontograma" query={odontogram}>{(chart) => {
            const teeth = chart && chartEditable(chart.datos) ? Object.values(toothDrafts(chart.datos)) : []
            const byCondition = [...new Set(teeth.map((tooth) => tooth.condition))].map((condition) => `${teeth.filter((tooth) => tooth.condition === condition).length} ${conditionOf(condition)?.label.toLocaleLowerCase('es') ?? condition}`)
            return <><StatusIcon ok={Boolean(chart)} partial={false}/><div><p className="summary-status-name">Odontograma</p><p className="summary-status-text">{!chart ? 'No registrado.' : !chartEditable(chart.datos) ? 'Registrado en un formato que esta vista no interpreta.' : teeth.length ? `Registrado · ${teeth.length} ${teeth.length === 1 ? 'pieza anotada' : 'piezas anotadas'} (${byCondition.join(', ')}).` : 'Registrado sin piezas anotadas.'}</p></div><Link className="summary-link" to={`${base}/diagnosticos`}>Abrir odontograma</Link></>
          }}</Block></li>
          <li><Block label="las evidencias" query={evidence}>{(records) => <><StatusIcon ok={records.length > 0} partial={false}/><div><p className="summary-status-name">Evidencias clínicas</p><p className="summary-status-text">{records.length ? `${records.length} ${records.length === 1 ? 'archivo' : 'archivos'}: ${evidenceCounts(records).map((item) => `${item.count} ${item.label.toLocaleLowerCase('es')}`).join(', ')}.` : 'Sin evidencias registradas.'}</p></div><Link className="summary-link" to={`${base}/radiografias`}>Abrir evidencias</Link></>}</Block></li>
        </ul>
      </Card>

      <Card icon={CalendarClock} id="summary-upcoming-title" title="Próximas citas">
        <Block label="las citas médicas" query={appointments} restricted={!doctor}>{(records) => {
          const upcoming = upcomingAppointments(records, today).slice(0, 3)
          return upcoming.length ? <ul className="summary-list">{upcoming.map((record) => <li key={record.id}><div className="min-w-0"><p className="summary-list-title">{record.fecha ? formatDate(record.fecha) : 'Fecha no registrada'}{timeOf(record.hora_inicio) ? ` · ${timeOf(record.hora_inicio)}` : ''}</p>{record.estado ? <span className={`admin-pill admin-pill-${appointmentStatusTones[record.estado]}`}>{appointmentStatusLabels[record.estado]}</span> : null}</div>{record.fecha ? <button className="summary-link" onClick={() => openAgendaDay(record.fecha!.slice(0, 10))} type="button">Ver en agenda</button> : null}</li>)}</ul> : <p className="summary-empty">No hay citas programadas desde hoy.</p>
        }}</Block>
      </Card>

      <Card icon={History} id="summary-last-title" title="Últimas consultas">
        <Block label="las citas médicas" query={appointments} restricted={!doctor}>{(records) => {
          const done = completedAppointments(records).slice(0, 3)
          return done.length ? <ul className="summary-list">{done.map((record) => <li key={record.id}><div className="min-w-0"><p className="summary-list-title">{record.fecha ? formatDate(record.fecha) : 'Fecha no registrada'}</p><p className="summary-list-text">{record.diagnostico?.trim() ? `Diagnóstico: ${record.diagnostico.trim()}` : 'Sin diagnóstico registrado.'}</p></div></li>)}</ul> : <p className="summary-empty">No hay consultas completadas.</p>
        }}</Block>
      </Card>

      <Card action={doctor ? <Link className="summary-link" to={`${base}/diagnosticos?apartado=diagnostico`}>Ver todos</Link> : undefined} icon={Stethoscope} id="summary-diagnosis-title" title="Diagnósticos y tratamientos">
        <Block label="los datos clínicos" query={appointments} restricted={!doctor}>{(records) => {
          const diagnoses = clinicalNotes(records, 'diagnostico')
          const treatments = clinicalNotes(records, 'tratamiento')
          return <dl className="summary-facts">
            <div><dt><Stethoscope aria-hidden="true" size={14}/>Diagnósticos registrados</dt><dd>{diagnoses.length}{diagnoses[0] ? <span className="summary-fact-latest">Último ({diagnoses[0].fecha ? formatDate(diagnoses[0].fecha) : 'sin fecha'}): {diagnoses[0].diagnostico}</span> : <span className="summary-fact-latest">Ninguno registrado.</span>}</dd></div>
            <div><dt><Syringe aria-hidden="true" size={14}/>Tratamientos registrados</dt><dd>{treatments.length}{treatments[0] ? <span className="summary-fact-latest">Último ({treatments[0].fecha ? formatDate(treatments[0].fecha) : 'sin fecha'}): {treatments[0].tratamiento}</span> : <span className="summary-fact-latest">Ninguno registrado.</span>}</dd></div>
          </dl>
        }}</Block>
      </Card>

      <Card icon={FileImage} id="summary-activities-title" title="Actividades recientes">
        <Block label="las actividades" query={activities}>{({ items: records }) => {
          const recent = [...records].sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 3)
          return recent.length ? <ul className="summary-list">{recent.map((activity) => <li key={activity.id}><div className="min-w-0"><p className="summary-list-title">{activity.actividad}</p><p className="summary-list-text">{formatDate(activity.fecha)}</p></div></li>)}</ul> : <p className="summary-empty">No hay actividades registradas.</p>
        }}</Block>
      </Card>

      <Card icon={Images} id="summary-timeline-title" title="Línea de tiempo clínica" wide>
        {timelineErrors.length ? <p className="summary-note summary-note-error" role="alert"><AlertTriangle aria-hidden="true" size={14}/>Línea de tiempo incompleta: no fue posible consultar {timelineErrors.join(' ni ')}.</p> : null}
        {!doctor ? <p className="summary-note"><Lock aria-hidden="true" size={14}/>Las citas médicas no se incluyen porque no están disponibles para tu rol.</p> : null}
        {activitiesPartial ? <p className="summary-note summary-note-error" role="status"><AlertTriangle aria-hidden="true" size={14}/>Línea de tiempo parcial: se muestran {activitiesPartial.items.length} de {activitiesPartial.total} actividades.</p> : null}
        {!timelineReady && !timelineErrors.length ? <p className="summary-note" role="status"><span aria-hidden="true" className="admin-spinner"/>Reuniendo los registros…</p>
          : timeline.length ? <>
            <ol aria-label="Registros del paciente en orden cronológico, del más reciente al más antiguo" className="summary-timeline">{timeline.slice(0, visible).map((event) => <li data-kind={event.kind} key={event.id}>
              <p className="summary-timeline-date">{event.date ? formatDate(event.date) : 'Fecha no registrada'}{event.time ? ` · ${event.time}` : ''}</p>
              <p className="summary-timeline-title"><span className="summary-timeline-kind">{event.kind === 'cita' ? 'Cita' : event.kind === 'actividad' ? 'Actividad' : 'Evidencia'}</span>{event.title}</p>
              {event.detail ? <p className="summary-timeline-detail">{event.detail}</p> : null}
            </li>)}</ol>
            {timeline.length > visible ? <button className={buttonClassName({ variant: 'secondary', size: 'sm', className: 'mt-3' })} onClick={() => setVisible((count) => count + TIMELINE_STEP)} type="button">Mostrar {Math.min(TIMELINE_STEP, timeline.length - visible)} registros más</button> : null}
          </> : <p className="summary-empty">No hay registros clínicos con fecha para este paciente.</p>}
      </Card>
    </div>
  </div>
}

function StatusIcon({ ok, partial = false }: { ok: boolean; partial?: boolean }) {
  return ok ? <CheckCircle2 aria-hidden="true" className="summary-status-icon is-ok" size={18}/> : <CircleDashed aria-hidden="true" className={`summary-status-icon${partial ? ' is-partial' : ''}`} size={18}/>
}
