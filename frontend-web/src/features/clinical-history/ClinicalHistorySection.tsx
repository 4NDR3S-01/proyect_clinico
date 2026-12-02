import { isAxiosError } from 'axios'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useOutletContext } from 'react-router-dom'
import { ZodError } from 'zod'
import { ClipboardList, Pencil } from 'lucide-react'
import { ErrorState } from '../../components/states/ErrorState'
import { LoadingState } from '../../components/states/LoadingState'
import { Button } from '../../components/ui/Button'
import { Notice } from '../../components/ui/Notice'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { useAuth } from '../auth/authContext'
import type { Patient } from '../patients/patientService'
import { PatientFacts } from '../patients/PatientFacts'
import { ClinicalHistoryForm } from './ClinicalHistoryForm'
import { historyFormFields } from './historyFormFields'
import { HISTORY_FIELD_TOTAL, historyBlocks, recordedCount } from './historyDisplay'
import '../patients/clinical.css'
import { coversAllFields, FIELD_ERRORS_SUMMARY, serverFieldErrors, type ServerFieldErrors } from '../../utils/serverValidation'
import { createClinicalHistory, getClinicalHistoryByPatient, updateClinicalHistory, type ClinicalHistory, type ClinicalHistoryFields } from './clinicalHistoryService'

type HistoryState = { kind: 'loading' } | { kind: 'absent' } | { kind: 'ready'; history: ClinicalHistory } | { kind: 'error'; message: string }

function historyError(error: unknown): string {
  if (isAxiosError(error)) {
    if (!error.response) return 'No fue posible comunicarse con el servidor. Inténtalo de nuevo.'
    if (error.response.status === 422) {
      const message = (error.response.data as { message?: unknown } | undefined)?.message
      if (typeof message === 'string' && message.trim() && message.length <= 300 && !/exception|stack|token|password|sqlstate/i.test(message)) return message
      return 'Revisa los datos del historial clínico.'
    }
    if (error.response.status === 404) return 'El historial clínico ya no está disponible. Vuelve a consultar el expediente.'
    if (error.response.status === 403) return 'No tienes permiso para modificar este historial clínico.'
    if (error.response.status === 401) return 'Tu sesión ya no está disponible.'
  }
  return 'No fue posible verificar el historial clínico. Inténtalo de nuevo.'
}

export function ClinicalHistorySection() {
  const patient = useOutletContext<Patient>()
  const { user } = useAuth()
  const canWrite = user?.role === 'doctora'
  const [state, setState] = useState<HistoryState>({ kind: 'loading' })
  const [editing, setEditing] = useState(false)
  const [mutationError, setMutationError] = useState<string | null>(null)
  const [mutationFieldErrors, setMutationFieldErrors] = useState<ServerFieldErrors | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const mutationPending = useRef(false)
  const requestId = useRef(0)
  const editTrigger = useRef<HTMLButtonElement>(null)
  const restoreEditFocus = useRef(false)

  const load = useCallback(async (signal?: AbortSignal): Promise<HistoryState> => {
    const id = ++requestId.current
    let next: HistoryState
    try {
      const history = await getClinicalHistoryByPatient(patient.id, signal)
      if (history.paciente_id !== patient.id) throw new Error('Invalid clinical history patient')
      next = { kind: 'ready', history }
    } catch (error) {
      next = isAxiosError(error) && error.response?.status === 404
        ? { kind: 'absent' }
        : { kind: 'error', message: historyError(error) }
    }
    if (id === requestId.current) setState(next)
    return next
  }, [patient.id])

  useEffect(() => {
    const activeRequest = requestId
    // Al salir o cambiar de paciente se cancela la petición (la guarda de requestId sigue evitando respuestas tardías).
    const controller = new AbortController()
    void load(controller.signal)
    return () => { activeRequest.current++; controller.abort() }
  }, [load])

  useEffect(() => {
    if (!editing && restoreEditFocus.current) {
      editTrigger.current?.focus()
      restoreEditFocus.current = false
    }
  }, [editing])

  const save = async (values: ClinicalHistoryFields) => {
    if (mutationPending.current) return
    mutationPending.current = true
    setMutationError(null)
    setMutationFieldErrors(null)
    setSuccess(null)
    try {
      const history = state.kind === 'ready'
        ? await updateClinicalHistory(state.history.id, values)
        : await createClinicalHistory({ paciente_id: patient.id, ...values })
      if (history.paciente_id !== patient.id) throw new Error('Invalid clinical history patient')
      ++requestId.current
      setState({ kind: 'ready', history })
      setEditing(false)
      setSuccess(state.kind === 'ready' ? 'Historial clínico actualizado.' : 'Historial clínico registrado.')
    } catch (error) {
      const fieldErrors = serverFieldErrors(error)
      setMutationFieldErrors(fieldErrors)
      setMutationError(error instanceof ZodError
        ? 'La respuesta del servidor no permite verificar los cambios. Consulta nuevamente el historial antes de intentar guardar.'
        : coversAllFields(fieldErrors, historyFormFields) ? FIELD_ERRORS_SUMMARY : historyError(error))
      if (error instanceof ZodError || (isAxiosError(error) && (error.response?.status === 404 || (state.kind === 'absent' && error.response?.status === 422)))) {
        const synced = await load()
        if (synced.kind === 'ready' && (state.kind === 'absent' || error instanceof ZodError || (isAxiosError(error) && error.response?.status === 404))) setEditing(false)
        if (synced.kind === 'absent' && state.kind === 'ready') setEditing(false)
      }
    } finally {
      mutationPending.current = false
    }
  }

  const general = <aside aria-labelledby="patient-general-title" className="admin-surface clinical-panel clinical-history-aside"><p className="admin-kicker">Contacto</p><h2 className="clinical-aside-title" id="patient-general-title">Datos generales del paciente</h2><p className="clinical-panel-text">Código, nombre y cédula se muestran en el encabezado.</p><div className="mt-3"><PatientFacts fields="contact" patient={patient}/></div></aside>
  const layout = (content: ReactNode) => <div className="clinical-history-layout">{content}{general}</div>
  if (state.kind === 'loading') return layout(<section aria-label="Historial clínico" className="admin-surface clinical-panel"><LoadingState rows={5}/></section>)
  if (state.kind === 'error') return layout(<section aria-label="Historial clínico" className="admin-surface clinical-panel"><ErrorState description={state.message} onRetry={() => { setState({ kind: 'loading' }); void load() }}/></section>)

  const recorded = state.kind === 'ready' ? recordedCount(state.history) : 0
  const value = (text: string | null) => text?.trim() ? <p className="clinical-history-text">{text}</p> : <p className="clinical-history-empty">No registrado</p>
  return layout(
    <section aria-labelledby="clinical-history-title" className="admin-surface clinical-panel">
      <div className="clinical-panel-head">
        <div className="min-w-0">
          <p className="admin-kicker">Ficha médica</p>
          <h2 className="clinical-panel-title" id="clinical-history-title">Historial clínico</h2>
          {state.kind === 'ready' ? <p className="clinical-panel-text">{recorded} de {HISTORY_FIELD_TOTAL} apartados con información registrada.</p> : null}
        </div>
        <div className="clinical-panel-actions">
          {state.kind === 'ready' ? <StatusBadge dot tone={editing ? 'warning' : 'completed'}>{editing ? 'En edición' : 'Registrado'}</StatusBadge> : <StatusBadge dot tone="pending">Sin registrar</StatusBadge>}
          {state.kind === 'ready' && canWrite && !editing ? <Button onClick={() => { setMutationError(null); setMutationFieldErrors(null); setSuccess(null); setEditing(true) }} ref={editTrigger} variant="secondary"><Pencil aria-hidden="true" size={16}/>Editar historial</Button> : null}
        </div>
      </div>
      {success ? <Notice className="mt-5 admin-reveal" onDismiss={() => setSuccess(null)} tone="success">{success}</Notice> : null}
      {mutationError && !(state.kind === 'absent' && canWrite) && !(state.kind === 'ready' && editing) ? <Notice className="mt-5" tone="error">{mutationError}</Notice> : null}
      {state.kind === 'absent' ? (
        <div className="mt-6">
          <div className="clinical-history-absent"><ClipboardList aria-hidden="true" size={20}/><p>El paciente no tiene historial clínico registrado.</p></div>
          {canWrite ? <div className="mt-6"><ClinicalHistoryForm error={mutationError} fieldErrors={mutationFieldErrors} onSave={save}/></div> : null}
        </div>
      ) : editing && canWrite ? (
        <div className="mt-6"><ClinicalHistoryForm error={mutationError} fieldErrors={mutationFieldErrors} initial={state.history} onCancel={() => { restoreEditFocus.current = true; setMutationError(null); setMutationFieldErrors(null); setEditing(false) }} onSave={save}/></div>
      ) : (
        <div className="clinical-history-view">
          <dl aria-label="Información general" className="clinical-history-general">
            <div><dt>Sexo</dt><dd className={state.history.sexo?.trim() ? undefined : 'clinical-history-empty'}>{state.history.sexo ?? 'No registrado'}</dd></div>
            <div><dt>Lugar de nacimiento</dt><dd className={state.history.lugar_nacimiento?.trim() ? undefined : 'clinical-history-empty'}>{state.history.lugar_nacimiento ?? 'No registrado'}</dd></div>
          </dl>
          <div className="clinical-history-blocks">
            {historyBlocks.map(({ name, label, icon: Icon, tone }) => <section aria-labelledby={`history-view-${name}`} className={`clinical-history-block clinical-tone-${tone}`} key={name}><h3 className="clinical-history-block-title" id={`history-view-${name}`}><Icon aria-hidden="true" size={16}/>{label}</h3>{value(state.history[name])}</section>)}
          </div>
        </div>
      )}
    </section>,
  )
}
