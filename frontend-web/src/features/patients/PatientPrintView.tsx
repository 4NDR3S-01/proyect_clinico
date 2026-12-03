import { isAxiosError } from 'axios'
import { ArrowLeft, Printer } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { buttonClassName } from '../../components/ui/buttonStyles'
import { Notice } from '../../components/ui/Notice'
import { useConfirmDialog } from '../../components/ui/useConfirmDialog'
import { useClinicalQuery } from '../../services/clinicalQuery'
import { formatDate, formatFileSize } from '../../utils/displayFormat'
import { getAllActivities } from '../activities/activityService'
import { appointmentStatusLabels } from '../agenda/appointmentStatus'
import { useAuth } from '../auth/authContext'
import { getClinicalHistoryByPatient } from '../clinical-history/clinicalHistoryService'
import { getPatientEvidence } from '../evidence/evidenceService'
import { conditionOf, toothName } from './odontogramDisplay'
import { chartEditable, getOdontogram, toothDrafts } from './odontogramService'
import { getPatientClinicalAppointments, patientAppointmentsKey } from './patientAppointments'
import { ageFromBirthDate } from './patientDisplay'
import type { Patient } from './patientService'
import { clinicalNotes } from './patientSummary'
import './patientPrint.css'

type SectionId = 'contacto' | 'historia' | 'odontograma' | 'diagnosticos' | 'citas' | 'actividades' | 'evidencias'
type SectionDef = { id: SectionId; label: string; hint: string; doctorOnly?: boolean; initial: boolean }
const SECTIONS: SectionDef[] = [
  { id: 'contacto', label: 'Datos de contacto', hint: 'Teléfono y dirección', initial: false },
  { id: 'historia', label: 'Historia clínica', hint: 'Antecedentes, cirugías y medicación', initial: true },
  { id: 'odontograma', label: 'Odontograma', hint: 'Piezas con anotaciones', initial: true },
  { id: 'diagnosticos', label: 'Diagnósticos y tratamientos', hint: 'Registrados en las citas médicas', doctorOnly: true, initial: true },
  { id: 'citas', label: 'Historial de citas', hint: 'Fechas y estados', doctorOnly: true, initial: false },
  { id: 'actividades', label: 'Actividades', hint: 'Procedimientos registrados', initial: false },
  { id: 'evidencias', label: 'Listado de evidencias', hint: 'Solo nombres y fechas, sin imágenes', initial: false },
]
const historyLabels = [['sexo', 'Sexo'], ['lugar_nacimiento', 'Lugar de nacimiento'], ['antecedentes_enfermedades', 'Antecedentes de enfermedades'], ['cirugias', 'Cirugías'], ['medicacion_actual', 'Medicación actual']] as const
const generatedFormat = new Intl.DateTimeFormat('es-EC', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })
type Query<T> = { data: T | undefined; isError: boolean; isFetching: boolean; refetch: () => unknown }
type SectionState = 'ready' | 'loading' | 'error'
const stateOf = <T,>(query: Query<T>): SectionState => query.isError ? 'error' : query.data === undefined ? 'loading' : 'ready'

async function historyOrNull(patientId: string) {
  try { return await getClinicalHistoryByPatient(patientId) } catch (error) {
    if (isAxiosError(error) && error.response?.status === 404) return null
    throw error
  }
}

/** Sección del documento: marca siempre la información no registrada o no consultada. */
function DocSection<T>({ title, query, children }: { title: string; query: Query<T>; children: (data: T) => ReactNode }) {
  return <section className="record-print-section">
    <h2 className="record-print-heading">{title}</h2>
    {query.isError ? <p className="record-print-missing" data-missing="error">No se pudo consultar esta sección: la información impresa está incompleta.</p>
      : query.data === undefined ? <p className="record-print-missing" data-missing="loading">Consultando…</p>
        : children(query.data)}
  </section>
}

/** Vista previa e impresión A4 del expediente con las secciones que el usuario elija (sin servicios externos). */
export function PatientPrintView() {
  const patient = useOutletContext<Patient>()
  const { user } = useAuth()
  const doctor = user?.role === 'doctora'
  const available = SECTIONS.filter((section) => !section.doctorOnly || doctor)
  const [selected, setSelected] = useState<Record<SectionId, boolean>>(() => Object.fromEntries(SECTIONS.map((section) => [section.id, section.initial && (!section.doctorOnly || doctor)])) as Record<SectionId, boolean>)
  const [warning, setWarning] = useState<string[] | null>(null)
  const [generatedAt, setGeneratedAt] = useState(() => new Date())
  const { confirm, dialog } = useConfirmDialog()
  const base = `/pacientes/${encodeURIComponent(patient.id)}`
  const on = (id: SectionId) => selected[id] && available.some((section) => section.id === id)

  // Cada consulta se hace solo si su sección está marcada: no se descarga información que no se va a imprimir.
  const history = useClinicalQuery(['clinical-history', patient.id], () => historyOrNull(patient.id), { enabled: on('historia') })
  const odontogram = useClinicalQuery(['odontogram', patient.id], (signal) => getOdontogram(patient.id, signal), { enabled: on('odontograma') })
  const appointments = useClinicalQuery(patientAppointmentsKey(patient.id), (signal) => getPatientClinicalAppointments(patient.id, signal), { enabled: doctor && (on('diagnosticos') || on('citas')) })
  const activities = useClinicalQuery(['activities', 'patient', patient.codigo_paciente], (signal) => getAllActivities({ codigo_paciente: patient.codigo_paciente }, signal), { enabled: on('actividades') })
  const evidence = useClinicalQuery(['evidence', patient.id], (signal) => getPatientEvidence(patient.id, signal), { enabled: on('evidencias') })
  const queries: [SectionId, Query<unknown>][] = [['historia', history], ['odontograma', odontogram], ['diagnosticos', appointments], ['citas', appointments], ['actividades', activities], ['evidencias', evidence]]
  const active = queries.filter(([id]) => on(id))
  const waiting = active.some(([, query]) => stateOf(query) === 'loading')
  const failed = active.filter(([, query]) => stateOf(query) === 'error').map(([id]) => SECTIONS.find((section) => section.id === id)!.label)
  // Etapa 7.1 · actividades paginadas: una descarga parcial (tope de páginas) se declara incompleta, igual que un error.
  const partial = on('actividades') && activities.data && !activities.data.complete ? [`Actividades (parcial: ${activities.data.items.length} de ${activities.data.total})`] : []
  const incomplete = [...failed, ...partial]

  useEffect(() => {
    const restore = document.title
    const onAfter = () => { document.title = restore }
    window.addEventListener('afterprint', onAfter)
    return () => { window.removeEventListener('afterprint', onAfter); document.title = restore }
  }, [])

  const print = async () => {
    if (waiting) return
    let notes: string[] | null = null
    if (incomplete.length) {
      const accepted = await confirm({ title: 'Hay secciones incompletas', message: <>No se pudo consultar:<ul className="record-print-issues">{incomplete.map((label) => <li key={label}>{label}</li>)}</ul>El documento indicará que está incompleto.</>, confirmLabel: 'Imprimir igualmente', cancelLabel: 'Cancelar', tone: 'primary' })
      if (!accepted) return
      notes = incomplete
    }
    setWarning(notes)
    setGeneratedAt(new Date())
    // Nombre sugerido del PDF: código y fecha, sin el nombre del paciente.
    document.title = `Expediente ${patient.codigo_paciente} · ${new Date().toISOString().slice(0, 10)}`
    window.setTimeout(() => window.print(), 0)
  }

  const age = ageFromBirthDate(patient.fecha_nacimiento)
  const toggle = (id: SectionId) => setSelected((current) => ({ ...current, [id]: !current[id] }))

  return <div className="record-print-page">
    <div className="record-print-controls admin-surface">
      <div className="record-print-controls-head">
        <div><h2 className="record-print-controls-title">Imprimir expediente</h2><p className="record-print-controls-text">Elige las secciones, revisa la vista previa e imprime o guarda como PDF desde el navegador. Solo se consultan las secciones marcadas.</p></div>
        <div className="record-print-controls-actions"><Link className={buttonClassName({ variant: 'secondary', size: 'sm' })} to={`${base}/resumen`}><ArrowLeft aria-hidden="true" size={15}/>Volver al resumen</Link><button className={buttonClassName({ size: 'sm' })} disabled={waiting} onClick={() => { void print() }} type="button"><Printer aria-hidden="true" size={15}/>{waiting ? 'Preparando…' : 'Imprimir'}</button></div>
      </div>
      <fieldset className="record-print-options"><legend className="record-print-legend">Secciones a incluir</legend>
        <label className="record-print-option is-fixed"><input checked disabled type="checkbox"/><span><strong>Identificación del paciente</strong><small>Nombre, código, cédula y edad (siempre incluida)</small></span></label>
        {available.map((section) => <label className="record-print-option" key={section.id}><input checked={selected[section.id]} onChange={() => toggle(section.id)} type="checkbox"/><span><strong>{section.label}</strong><small>{section.hint}</small></span></label>)}
      </fieldset>
      {failed.length ? <Notice tone="warning" title="Secciones sin consultar">{failed.join(', ')}. <button className="record-print-retry" onClick={() => { for (const [, query] of active) if (stateOf(query) === 'error') void query.refetch() }} type="button">Reintentar</button> o imprime con el aviso de documento incompleto.</Notice> : null}
    </div>

    <p className="record-print-preview-label" id="record-print-preview">Vista previa</p>
    <article aria-labelledby="record-print-preview" className="record-print-doc">
      <header className="record-print-doc-head">
        <div><p className="record-print-clinic">Clínica Dental · Historial clínico odontológico</p><h1 className="record-print-title">Expediente clínico</h1></div>
        <p className="record-print-generated">Generado el {generatedFormat.format(generatedAt)}{user?.name ? ` por ${user.name}` : ''}</p>
      </header>
      {warning?.length ? <p className="record-print-warning" role="note">Documento incompleto: no se pudo consultar {warning.join(', ')}.</p> : null}

      <section className="record-print-section">
        <h2 className="record-print-heading">Identificación del paciente</h2>
        <dl className="record-print-facts">
          <div><dt>Nombre</dt><dd>{patient.nombres}</dd></div>
          <div><dt>Código</dt><dd>{patient.codigo_paciente}</dd></div>
          <div><dt>Cédula</dt><dd>{patient.cedula}</dd></div>
          <div><dt>Fecha de nacimiento</dt><dd>{patient.fecha_nacimiento ? `${formatDate(patient.fecha_nacimiento)}${age !== null ? ` (${age === 1 ? '1 año' : `${age} años`})` : ''}` : 'No registrada'}</dd></div>
          {on('contacto') ? <><div><dt>Teléfono</dt><dd>{patient.telefono?.trim() || 'No registrado'}</dd></div><div><dt>Dirección</dt><dd>{patient.direccion?.trim() || 'No registrada'}</dd></div></> : null}
        </dl>
      </section>

      {on('historia') ? <DocSection query={history} title="Historia clínica">{(record) => record ? <dl className="record-print-facts record-print-facts-block">{historyLabels.map(([field, label]) => <div key={field}><dt>{label}</dt><dd>{record[field]?.trim() || <span className="record-print-empty">No registrado</span>}</dd></div>)}</dl> : <p className="record-print-missing" data-missing="absent">Historia clínica no registrada.</p>}</DocSection> : null}

      {on('odontograma') ? <DocSection query={odontogram} title="Odontograma">{(chart) => {
        if (!chart) return <p className="record-print-missing" data-missing="absent">Odontograma no registrado.</p>
        if (!chartEditable(chart.datos)) return <p className="record-print-missing" data-missing="absent">Registrado en un formato que esta vista no puede imprimir.</p>
        const teeth = Object.entries(toothDrafts(chart.datos)).map(([tooth, draft]) => ({ tooth: Number(tooth), ...draft })).sort((a, b) => a.tooth - b.tooth)
        return teeth.length ? <table className="record-print-table"><thead><tr><th scope="col">Pieza</th><th scope="col">Estado</th><th scope="col">Nota</th></tr></thead><tbody>{teeth.map((tooth) => <tr key={tooth.tooth}><td>{tooth.tooth} · {toothName(tooth.tooth)}</td><td>{conditionOf(tooth.condition)?.label ?? tooth.condition}</td><td>{tooth.note?.trim() || '—'}</td></tr>)}</tbody></table> : <p className="record-print-missing" data-missing="absent">Odontograma registrado sin piezas anotadas.</p>
      }}</DocSection> : null}

      {on('diagnosticos') ? <DocSection query={appointments} title="Diagnósticos y tratamientos">{(records) => {
        const notes = [...new Set([...clinicalNotes(records, 'diagnostico'), ...clinicalNotes(records, 'tratamiento')])].sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? ''))
        return notes.length ? <table className="record-print-table"><thead><tr><th scope="col">Fecha</th><th scope="col">Diagnóstico</th><th scope="col">Tratamiento</th><th scope="col">Observación</th></tr></thead><tbody>{notes.map((record) => <tr key={record.id}><td>{record.fecha ? formatDate(record.fecha) : 'Sin fecha'}</td><td>{record.diagnostico?.trim() || '—'}</td><td>{record.tratamiento?.trim() || '—'}</td><td>{record.observacion?.trim() || '—'}</td></tr>)}</tbody></table> : <p className="record-print-missing" data-missing="absent">Sin diagnósticos ni tratamientos registrados.</p>
      }}</DocSection> : null}

      {on('citas') ? <DocSection query={appointments} title="Historial de citas">{(records) => records.length ? <table className="record-print-table"><thead><tr><th scope="col">Fecha</th><th scope="col">Hora</th><th scope="col">Estado</th></tr></thead><tbody>{records.map((record) => <tr key={record.id}><td>{record.fecha ? formatDate(record.fecha) : 'Sin fecha'}</td><td>{record.hora_inicio?.slice(0, 5) ?? '—'}{record.hora_fin ? `–${record.hora_fin.slice(0, 5)}` : ''}</td><td>{record.estado ? appointmentStatusLabels[record.estado] : 'Sin estado'}</td></tr>)}</tbody></table> : <p className="record-print-missing" data-missing="absent">Sin citas médicas registradas.</p>}</DocSection> : null}

      {on('actividades') ? <DocSection query={activities} title="Actividades">{({ items: records, complete, total }) => <>{complete ? null : <p className="record-print-missing" data-missing="partial">Información parcial: se incluyen {records.length} de {total} actividades.</p>}{records.length ? <table className="record-print-table"><thead><tr><th scope="col">Fecha</th><th scope="col">Actividad</th></tr></thead><tbody>{[...records].sort((a, b) => b.fecha.localeCompare(a.fecha)).map((activity) => <tr key={activity.id}><td>{formatDate(activity.fecha)}</td><td>{activity.actividad}</td></tr>)}</tbody></table> : <p className="record-print-missing" data-missing="absent">Sin actividades registradas.</p>}</>}</DocSection> : null}

      {on('evidencias') ? <DocSection query={evidence} title="Listado de evidencias">{(records) => records.length ? <table className="record-print-table"><thead><tr><th scope="col">Fecha</th><th scope="col">Tipo</th><th scope="col">Archivo</th><th scope="col">Descripción</th></tr></thead><tbody>{records.map((record) => <tr key={record.id}><td>{formatDate(record.fecha)}</td><td>{record.tipo === 'rx' ? 'Radiografía' : record.tipo === 'caso_clinico' ? 'Caso clínico' : 'Documento'}</td><td>{record.nombre_archivo} ({formatFileSize(record.tamano)})</td><td>{record.descripcion?.trim() || '—'}</td></tr>)}</tbody></table> : <p className="record-print-missing" data-missing="absent">Sin evidencias registradas.</p>}</DocSection> : null}

      <footer className="record-print-foot">Documento informativo generado por el sistema a partir de los registros disponibles. No incluye firma ni sello profesional y no sustituye un certificado médico.</footer>
    </article>
    {dialog}
  </div>
}
