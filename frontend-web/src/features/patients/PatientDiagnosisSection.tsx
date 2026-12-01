import { CalendarClock, ClipboardPlus, MessageSquareText, Stethoscope, Syringe } from 'lucide-react'
import { Link, useOutletContext, useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { EmptyState } from '../../components/states/EmptyState'
import { ErrorState } from '../../components/states/ErrorState'
import { LoadingState } from '../../components/states/LoadingState'
import { buttonClassName } from '../../components/ui/buttonStyles'
import { Notice } from '../../components/ui/Notice'
import { apiClient } from '../../services/apiClient'
import { useClinicalQuery } from '../../services/clinicalQuery'
import { formatDate } from '../../utils/displayFormat'
import { useAuth } from '../auth/authContext'
import { OdontogramPreview } from './OdontogramPreview'
import type { Patient } from './patientService'
import './clinical.css'

const topics = [{ id: 'odontograma', label: 'Odontograma' }, { id: 'diagnostico', label: 'Diagnóstico' }, { id: 'tratamientos', label: 'Tratamientos' }] as const
const clinicalAppointmentSchema = z.object({
  id: z.string().min(1), paciente_id: z.string().nullable(), tipo: z.enum(['personal', 'cita_medica']),
  fecha: z.string().nullable(), diagnostico: z.string().nullable(), tratamiento: z.string().nullable(), observacion: z.string().nullable(),
  hora_inicio: z.string().nullable().optional(),
})
type ClinicalAppointment = z.infer<typeof clinicalAppointmentSchema>

async function getPatientClinicalAppointments(patientId: string, signal: AbortSignal) {
  z.uuid().parse(patientId)
  if (!apiClient.defaults.baseURL) throw new Error('API no configurada')
  const { data } = await apiClient.get<unknown>('/agenda', { params: { tipo: 'cita_medica' }, signal })
  return z.object({ data: z.array(clinicalAppointmentSchema) }).parse(data).data
    .filter((record) => record.tipo === 'cita_medica' && record.paciente_id === patientId)
    .sort((a, b) => `${b.fecha ?? ''} ${b.hora_inicio ?? ''}`.localeCompare(`${a.fecha ?? ''} ${a.hora_inicio ?? ''}`))
}

const monthFormat = new Intl.DateTimeFormat('es-EC', { month: 'short', timeZone: 'UTC' })
function DateMark({ value }: { value: string | null }) {
  const date = value && /^\d{4}-\d{2}-\d{2}/.test(value) ? new Date(`${value.slice(0, 10)}T00:00:00Z`) : null
  if (!date || Number.isNaN(date.getTime())) return <span aria-hidden="true" className="clinical-date-mark clinical-date-mark-empty">—</span>
  return <span aria-hidden="true" className="clinical-date-mark"><span className="clinical-date-day">{date.getUTCDate()}</span><span className="clinical-date-month">{monthFormat.format(date).replace('.', '')}</span><span className="clinical-date-year">{date.getUTCFullYear()}</span></span>
}

function ClinicalAppointments({ patientId, treatment }: { patientId: string; treatment: boolean }) {
  const { user } = useAuth()
  const doctor = user?.role === 'doctora'
  const query = useClinicalQuery(['agenda', 'patient-clinical-appointments', patientId], (signal) => getPatientClinicalAppointments(patientId, signal), { enabled: doctor })
  const kind = treatment ? 'tratamientos' : 'diagnósticos'
  if (!doctor) return <Notice className="mt-4">La consulta de diagnósticos y tratamientos está disponible para la doctora desde las citas médicas.</Notice>
  if (query.isError) return <div className="mt-4"><ErrorState description="No fue posible consultar los datos clínicos de las citas médicas." onRetry={() => { void query.refetch() }}/></div>
  if (!query.data) return <LoadingState label={`Cargando ${kind}…`} rows={4}/>
  const field = (record: ClinicalAppointment) => (treatment ? record.tratamiento : record.diagnostico)?.trim()
  const records = query.data.filter((record) => Boolean(field(record)))
  if (!records.length) return <div className="mt-4"><EmptyState description={`Se registran al completar una cita médica con sus datos clínicos.`} icon={treatment ? Syringe : Stethoscope} title={`No hay ${kind} registrados en las citas médicas de este paciente.`}/></div>
  const Icon = treatment ? Syringe : Stethoscope
  return <div className="mt-4">
    <p className="clinical-section-text">{records.length === 1 ? '1 registro' : `${records.length} registros`} de las citas médicas de este paciente, del más reciente al más antiguo.</p>
    <ol aria-label={`Historial de ${kind}`} className="clinical-timeline">
      {records.map((record) => <li className={`clinical-timeline-item ${treatment ? 'clinical-kind-treatment' : 'clinical-kind-diagnosis'}`} key={record.id}>
        <DateMark value={record.fecha}/>
        <article className="clinical-timeline-card">
          <p className="clinical-timeline-meta"><CalendarClock aria-hidden="true" size={14}/>{record.fecha ? formatDate(record.fecha) : 'Fecha no registrada'}{record.hora_inicio ? ` · ${record.hora_inicio.slice(0, 5)}` : ''}</p>
          <p className="clinical-kind-label"><Icon aria-hidden="true" size={14}/>{treatment ? 'Tratamiento' : 'Diagnóstico'}</p>
          <p className="clinical-timeline-text">{field(record)}</p>
          {record.observacion?.trim() ? <div className="clinical-observation"><MessageSquareText aria-hidden="true" size={14}/><p><span className="clinical-observation-label">Observación: </span>{record.observacion}</p></div> : null}
          <Link className="clinical-timeline-link" to="/citas-medicas">Ver cita médica</Link>
        </article>
      </li>)}
    </ol>
  </div>
}

export function PatientDiagnosisSection() {
  const [params, setParams] = useSearchParams()
  const patient = useOutletContext<Patient>()
  const { user } = useAuth()
  const selected = topics.find(({ id }) => id === params.get('apartado')) ?? topics[0]
  return <section aria-labelledby="clinical-evaluation-title" className="admin-surface clinical-panel">
    <div className="clinical-panel-head">
      <div><p className="admin-kicker">Expediente clínico</p><h2 className="clinical-panel-title" id="clinical-evaluation-title">Evaluación clínica</h2></div>
      {user?.role === 'doctora' && selected.id !== 'odontograma' ? <Link className={buttonClassName({ variant: 'secondary', size: 'sm' })} to="/citas-medicas"><ClipboardPlus aria-hidden="true" size={15}/>Ir a Citas médicas</Link> : null}
    </div>
    <div aria-label="Apartados de evaluación clínica" className="clinical-segments" role="group">{topics.map(({ id, label }) => <button aria-pressed={selected.id === id} className="clinical-segment" data-clinical-navigation key={id} onClick={() => setParams(id === 'odontograma' ? {} : { apartado: id })} type="button">{label}</button>)}</div>
    <div className="clinical-evaluation-body">{selected.id === 'odontograma' ? <OdontogramPreview key={patient.id}/> : <><h3 className="clinical-section-title">{selected.label}</h3><ClinicalAppointments key={`${patient.id}-${selected.id}`} patientId={patient.id} treatment={selected.id === 'tratamientos'}/></>}</div>
  </section>
}
