import { isAxiosError } from 'axios'
import { ArrowLeft } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, Outlet, useParams } from 'react-router-dom'
import { ZodError } from 'zod'
import { ErrorState } from '../../components/states/ErrorState'
import { LoadingState } from '../../components/states/LoadingState'
import { AccessibleDialog } from '../../components/ui/AccessibleDialog'
import { buttonClassName } from '../../components/ui/buttonStyles'
import { discardChangesOptions, useConfirmDialog } from '../../components/ui/useConfirmDialog'
import { Notice } from '../../components/ui/Notice'
import { useAuth } from '../auth/authContext'
import { PatientEditForm } from './PatientEditForm'
import { PatientRecordHeader } from './PatientRecordHeader'
import './patients.css'
import { getPatient, updatePatient, type Patient, type UpdatePatientPayload } from './patientService'
import { patientLoadError } from './patientLoadError'
import { patientFormFields } from './createPatientSchema'
import { coversAllFields, FIELD_ERRORS_SUMMARY, serverFieldErrors, type ServerFieldErrors } from '../../utils/serverValidation'

type PatientState = { kind: 'loading' } | { kind: 'ready'; patient: Patient } | { kind: 'missing' } | { kind: 'error'; message: string }

function PatientDetail({ patientId }: { patientId: string }) {
  const { user } = useAuth()
  const [state, setState] = useState<PatientState>({ kind: 'loading' })
  const [editing, setEditing] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)
  const [editFieldErrors, setEditFieldErrors] = useState<ServerFieldErrors | null>(null)
  const [editBusy, setEditBusy] = useState(false)
  const [editDirty, setEditDirty] = useState(false)
  const { confirm: confirmDiscard, dialog: discardDialog } = useConfirmDialog()
  const [success, setSuccess] = useState<string | null>(null)
  const editPending = useRef(false)
  const editTrigger = useRef<HTMLButtonElement>(null)
  const readEditDirty = useRef<(() => boolean) | null>(null)
  const registerEditDirtyReader = useCallback((read: (() => boolean) | null) => { readEditDirty.current = read }, [])
  const load = () => {
    setState({ kind: 'loading' })
    void getPatient(patientId).then(
      (patient) => setState({ kind: 'ready', patient }),
      (error: unknown) => setState(isAxiosError(error) && error.response?.status === 404 ? { kind: 'missing' } : { kind: 'error', message: patientLoadError(error) }),
    )
  }

  useEffect(() => {
    let active = true
    // Al salir o cambiar de expediente se cancela la petición (no solo se ignora su respuesta).
    const controller = new AbortController()
    void getPatient(patientId, controller.signal).then(
      (patient) => { if (active) setState({ kind: 'ready', patient }) },
      (error: unknown) => { if (active) setState(isAxiosError(error) && error.response?.status === 404 ? { kind: 'missing' } : { kind: 'error', message: patientLoadError(error) }) },
    )
    return () => { active = false; controller.abort() }
  }, [patientId])

  const closeEdit = async () => {
    if (editPending.current) return
    if ((readEditDirty.current?.() ?? editDirty) && !(await confirmDiscard(discardChangesOptions('Hay cambios sin guardar en los datos del paciente. Si cierras, se perderán.')))) return
    setEditing(false)
    setEditDirty(false)
    setEditError(null)
    setEditFieldErrors(null)
    editTrigger.current?.focus()
  }

  const saveEdit = async (values: UpdatePatientPayload): Promise<boolean> => {
    if (editPending.current) return false
    editPending.current = true
    setEditBusy(true)
    setEditError(null)
    setEditFieldErrors(null)
    setSuccess(null)
    try {
      await updatePatient(patientId, values)
      const refreshed = await getPatient(patientId)
      setState({ kind: 'ready', patient: refreshed })
      setSuccess('Paciente actualizado correctamente.')
      setEditing(false)
      editTrigger.current?.focus()
      return true
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 404) {
        setEditing(false)
        load()
      } else if (isAxiosError(error) && error.response?.status === 422) {
        const message = (error.response.data as { message?: unknown } | undefined)?.message
        const fieldErrors = serverFieldErrors(error)
        setEditFieldErrors(fieldErrors)
        setEditError(coversAllFields(fieldErrors, patientFormFields) ? FIELD_ERRORS_SUMMARY : typeof message === 'string' && message.trim() ? message : 'Revisa los datos del paciente.')
      } else if (error instanceof ZodError) {
        setEditError('La respuesta del servidor no permite verificar la actualización. Vuelve a consultar el expediente.')
      } else {
        setEditError(patientLoadError(error))
      }
      return false
    } finally {
      editPending.current = false
      setEditBusy(false)
    }
  }

  if (state.kind === 'loading') return <div className="patients-page max-w-[1330px]"><div className="admin-surface patients-record patients-record-loading"><LoadingState label="Cargando información…" rows={3}/></div></div>
  if (state.kind === 'error') return <ErrorState description={state.message} onRetry={load}/>
  if (state.kind === 'missing') return <section className="admin-surface patients-missing" role="alert"><h1 className="admin-card-title">Paciente no encontrado</h1><p className="admin-muted mt-2 text-sm">Es posible que el enlace sea antiguo o que el registro ya no exista.</p><Link className={buttonClassName({ variant: 'secondary', className: 'mt-5' })} to="/pacientes"><ArrowLeft aria-hidden="true" size={16}/>Volver a Pacientes</Link></section>

  return (
    <div className="admin-reveal patients-page min-w-0 max-w-[1330px]">
      <Link className="patients-back" to="/pacientes"><ArrowLeft aria-hidden="true" size={16}/>Pacientes</Link>
      {success ? <Notice className="admin-reveal mb-4" dismissLabel="Cerrar confirmación" onDismiss={() => setSuccess(null)} tone="success">{success}</Notice> : null}
      {editing ? <AccessibleDialog busy={editBusy} description="Los cambios se guardan en el registro del paciente." onClose={() => { void closeEdit() }} title="Editar datos del paciente" titleId="edit-patient-title"><PatientEditForm error={editError} fieldErrors={editFieldErrors} onCancel={() => { void closeEdit() }} onDirtyChange={setEditDirty} onSave={saveEdit} registerDirtyReader={registerEditDirtyReader} patient={state.patient}/></AccessibleDialog> : null}
      {discardDialog}
      <PatientRecordHeader canEdit={user?.role === 'doctora' || user?.role === 'asistente'} editRef={editTrigger} onEdit={() => { setEditError(null); setEditFieldErrors(null); setSuccess(null); setEditing(true) }} patient={state.patient}/>
      <div className="mt-5"><Outlet context={state.patient}/></div>
    </div>
  )
}

export function PatientWorkspace() {
  const { patientId } = useParams()
  if (!patientId) return <Navigate replace to="/pacientes"/>
  return <PatientDetail key={patientId} patientId={patientId}/>
}
