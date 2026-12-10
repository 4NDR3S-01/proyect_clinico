import { isAxiosError } from 'axios'
import { KeyRound, Plus, Power, ShieldCheck, Trash2, UserRound, UsersRound } from 'lucide-react'
import { lazy, Suspense, useRef, useState } from 'react'
import { EmptyState } from '../../components/states/EmptyState'
import { ErrorState } from '../../components/states/ErrorState'
import { LoadingState } from '../../components/states/LoadingState'
import { AccessibleDialog } from '../../components/ui/AccessibleDialog'
import { Notice } from '../../components/ui/Notice'
import './users.css'
import { AssistantCreateForm } from '../modules/AssistantCreateForm'
import { AssistantPasswordForm } from './AssistantPasswordForm'
import { assistantFormFields, assistantPasswordFields } from './assistantFormFields'
import { coversAllFields, FIELD_ERRORS_SUMMARY, serverFieldErrors, type ServerFieldErrors } from '../../utils/serverValidation'
import { markClinicalQueriesStale, useClinicalQuery } from '../../services/clinicalQuery'
import { activateAssistant, changeAssistantPassword, createAssistant, deactivateAssistant, deleteAssistant, getAssistants, type Assistant, type ChangeAssistantPasswordValues, type CreateAssistantValues } from './assistantService'

type State = { kind: 'loading' } | { kind: 'ready'; assistants: Assistant[] } | { kind: 'error'; message: string }
type Confirmation = { action: 'desactivar' | 'eliminar'; assistant: Assistant }
type Mutation = 'create' | 'status' | 'delete' | 'password'
const PatientAccountsSection = lazy(() => import('./PatientAccountsSection').then((module) => ({ default: module.PatientAccountsSection })))

function requestError(error: unknown, fallback: string): string {
  if (isAxiosError(error)) {
    if (!error.response) return 'No fue posible comunicarse con el servidor. Inténtalo de nuevo.'
    if ([404, 409, 422].includes(error.response.status)) {
      const message = (error.response.data as { message?: unknown } | undefined)?.message
      if (typeof message === 'string' && message.trim()) return message
    }
  }
  return fallback
}

export function UsersPage() {
  const [accountsOpen, setAccountsOpen] = useState(false)
  const assistantsQuery = useClinicalQuery(['assistants'], getAssistants)
  const state: State = assistantsQuery.data ? { kind: 'ready', assistants: assistantsQuery.data }
    : assistantsQuery.isError ? { kind: 'error', message: requestError(assistantsQuery.error, 'No fue posible cargar las cuentas de asistentes.') } : { kind: 'loading' }
  const [createOpen, setCreateOpen] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [createFieldErrors, setCreateFieldErrors] = useState<ServerFieldErrors | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [passwordFieldErrors, setPasswordFieldErrors] = useState<ServerFieldErrors | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  const [passwordTarget, setPasswordTarget] = useState<Assistant | null>(null)
  const [mutation, setMutation] = useState<Mutation | null>(null)
  const mutationPending = useRef(false)
  const actionTrigger = useRef<HTMLButtonElement | null>(null)
  const createTrigger = useRef<HTMLButtonElement>(null)

  const load = async (): Promise<State> => {
    await markClinicalQueriesStale(['assistants'])
    const result = await assistantsQuery.refetch()
    return result.isSuccess && result.data ? { kind: 'ready', assistants: result.data }
      : { kind: 'error', message: requestError(result.error, 'No fue posible cargar las cuentas de asistentes.') }
  }

  const begin = (kind: Mutation) => {
    if (mutationPending.current) return false
    mutationPending.current = true
    setMutation(kind)
    setActionError(null)
    setSuccess(null)
    return true
  }
  const finish = () => { mutationPending.current = false; setMutation(null) }
  const closeCreate = () => {
    if (mutationPending.current) return
    setCreateOpen(false)
    setCreateError(null)
    setCreateFieldErrors(null)
    createTrigger.current?.focus()
  }
  const closeAction = () => {
    if (mutationPending.current) return
    setConfirmation(null)
    setPasswordTarget(null)
    setPasswordError(null)
    setPasswordFieldErrors(null)
    actionTrigger.current?.focus()
  }

  const onCreate = async (values: CreateAssistantValues): Promise<boolean> => {
    if (!begin('create')) return false
    setCreateError(null)
    setCreateFieldErrors(null)
    try {
      await createAssistant(values)
      setCreateOpen(false)
      if ((await load()).kind === 'ready') setSuccess('Cuenta de asistente creada correctamente.')
      else setActionError('La cuenta se creó, pero no fue posible actualizar el listado.')
      createTrigger.current?.focus()
      return true
    } catch (error) {
      const fieldErrors = serverFieldErrors(error)
      setCreateFieldErrors(fieldErrors)
      setCreateError(coversAllFields(fieldErrors, assistantFormFields) ? FIELD_ERRORS_SUMMARY : requestError(error, 'No fue posible crear la cuenta de asistente.'))
      if (isAxiosError(error) && error.response?.status === 409) await load()
      return false
    } finally { finish() }
  }

  const onToggle = async (assistant: Assistant): Promise<void> => {
    if (!begin('status')) return
    try {
      if (assistant.activo) await deactivateAssistant(assistant.id)
      else await activateAssistant(assistant.id)
      if ((await load()).kind === 'ready') setSuccess(assistant.activo ? 'Cuenta de asistente desactivada.' : 'Cuenta de asistente activada.')
      else setActionError('El estado cambió, pero no fue posible actualizar el listado.')
    } catch (error) {
      setActionError(requestError(error, 'No fue posible actualizar el estado de la cuenta.'))
      if (isAxiosError(error) && [404, 409].includes(error.response?.status ?? 0)) await load()
    } finally { finish(); setConfirmation(null); actionTrigger.current?.focus() }
  }

  const onDelete = async (assistant: Assistant): Promise<void> => {
    if (!begin('delete')) return
    try {
      await deleteAssistant(assistant.id)
      const refreshed = await load()
      if (refreshed.kind === 'ready' && !refreshed.assistants.some(({ id }) => id === assistant.id)) setSuccess('Cuenta de asistente eliminada correctamente.')
      else if (refreshed.kind === 'ready') setActionError('El servidor todavía devuelve esta cuenta. Vuelve a consultar antes de repetir la eliminación.')
    } catch (error) {
      setActionError(requestError(error, 'No fue posible eliminar la cuenta de asistente.'))
      if (isAxiosError(error) && error.response?.status === 404) await load()
    } finally { finish(); setConfirmation(null); actionTrigger.current?.focus() }
  }

  const onChangePassword = async (values: ChangeAssistantPasswordValues): Promise<boolean> => {
    if (!passwordTarget || !begin('password')) return false
    setPasswordError(null)
    setPasswordFieldErrors(null)
    try {
      await changeAssistantPassword(passwordTarget.id, values)
      setSuccess(`Contraseña de ${passwordTarget.name} actualizada.`)
      setPasswordTarget(null)
      actionTrigger.current?.focus()
      return true
    } catch (error) {
      const fieldErrors = serverFieldErrors(error)
      setPasswordFieldErrors(fieldErrors)
      setPasswordError(coversAllFields(fieldErrors, assistantPasswordFields) ? FIELD_ERRORS_SUMMARY : requestError(error, 'No fue posible cambiar la contraseña.'))
      if (isAxiosError(error) && error.response?.status === 404) await load()
      return false
    } finally { finish() }
  }

  return <div className="admin-reveal users-page max-w-[1160px] space-y-5">
    <div className="users-header"><div><p className="admin-kicker">Administración</p><h1 className="admin-page-title mt-1">Usuarios</h1><p className="admin-body mt-1 text-sm sm:text-base">Gestiona las cuentas del personal asistencial: acceso, contraseña y estado.</p></div><button className="admin-primary inline-flex min-h-11 items-center gap-2 rounded-[10px] px-5 text-sm font-semibold disabled:opacity-60" disabled={mutation !== null} onClick={() => { setCreateError(null); setCreateFieldErrors(null); setCreateOpen(true) }} ref={createTrigger} type="button"><Plus aria-hidden="true" size={18}/>Crear asistente</button></div>
    {success ? <Notice onDismiss={() => setSuccess(null)} tone="success">{success}</Notice> : null}
    {actionError ? <Notice onDismiss={() => setActionError(null)} tone="error">{actionError}</Notice> : null}
    {assistantsQuery.isFetching && state.kind === 'ready' ? <p className="admin-muted text-sm" role="status">Actualizando asistentes…</p> : null}
    {assistantsQuery.isError && state.kind === 'ready' ? <p className="text-sm text-red-700" role="alert">No fue posible actualizar los asistentes. <button className="dashboard-retry" onClick={() => { void load() }} type="button">Reintentar</button></p> : null}
    {state.kind === 'ready' && state.assistants.length ? <dl className="users-summary"><div><dt>Asistentes</dt><dd>{state.assistants.length}</dd></div><div><dt>Activas</dt><dd>{state.assistants.filter(({ activo }) => activo).length}</dd></div><div><dt>Inactivas</dt><dd>{state.assistants.filter(({ activo }) => !activo).length}</dd></div></dl> : null}
    {state.kind === 'loading' ? <LoadingState/> : state.kind === 'error' ? <ErrorState description={state.message} onRetry={() => { void load() }}/> : state.assistants.length === 0 ? <EmptyState description="No hay cuentas de asistentes registradas." icon={UserRound} title="Sin asistentes"/> : <div className="admin-surface users-panel"><div aria-hidden="true" className="users-table-head"><span>Persona</span><span>Usuario y correo</span><span>Rol</span><span>Estado</span><span>Acciones</span></div><ul aria-label="Cuentas de asistentes" className="users-list">{state.assistants.map((assistant) => <li className={`users-row${assistant.activo ? '' : ' is-inactive'}`} key={assistant.id}><div className="users-person"><span aria-hidden="true" className="users-avatar">{assistant.name.trim().charAt(0).toLocaleUpperCase('es')}</span><h2 className="users-name">{assistant.name}</h2></div><p className="users-contact"><span className="users-username">{assistant.username}</span><span>{assistant.email ?? 'Correo no registrado'}</span></p><span className="users-role"><ShieldCheck aria-hidden="true" size={14}/>Asistente</span><span className={`users-status ${assistant.activo ? 'is-active' : 'is-inactive'}`}><i aria-hidden="true"/>{assistant.activo ? 'Activa' : 'Inactiva'}</span><div className="users-actions"><button className="admin-secondary users-action" disabled={mutation !== null} onClick={(event) => { actionTrigger.current = event.currentTarget; if (assistant.activo) setConfirmation({ action: 'desactivar', assistant }); else void onToggle(assistant) }} type="button"><Power aria-hidden="true" size={15}/>{mutation === 'status' ? 'Actualizando…' : assistant.activo ? 'Desactivar' : 'Activar'}</button><button className="admin-secondary users-action" disabled={mutation !== null} onClick={(event) => { actionTrigger.current = event.currentTarget; setPasswordFieldErrors(null); setPasswordTarget(assistant) }} type="button"><KeyRound aria-hidden="true" size={15}/>Cambiar contraseña</button><button className="admin-danger-outline users-action" disabled={mutation !== null} onClick={(event) => { actionTrigger.current = event.currentTarget; setConfirmation({ action: 'eliminar', assistant }) }} type="button"><Trash2 aria-hidden="true" size={15}/>Eliminar</button></div></li>)}</ul></div>}
    {createOpen ? <AccessibleDialog busy={mutation === 'create'} onClose={closeCreate} title="Crear cuenta de asistente" titleId="assistant-create-title"><AssistantCreateForm error={createError} fieldErrors={createFieldErrors} onCancel={closeCreate} onCreate={onCreate}/></AccessibleDialog> : null}
    {confirmation ? <AccessibleDialog busy={mutation !== null} onClose={closeAction} title={confirmation.action === 'eliminar' ? 'Eliminar cuenta de asistente' : 'Desactivar cuenta de asistente'} titleId="assistant-confirm-title"><p className="admin-body text-sm">{confirmation.action === 'eliminar' ? `¿Eliminar la cuenta de ${confirmation.assistant.name}? Esta acción no se puede deshacer.` : `¿Desactivar la cuenta de ${confirmation.assistant.name}? Sus sesiones activas se cerrarán.`}</p><div className="mt-6 flex flex-wrap gap-3"><button className="admin-danger min-h-11 rounded-lg px-4 text-sm font-semibold disabled:opacity-60" data-dialog-initial disabled={mutation !== null} onClick={() => { if (confirmation.action === 'eliminar') void onDelete(confirmation.assistant); else void onToggle(confirmation.assistant) }} type="button">{mutation === 'delete' ? 'Eliminando…' : mutation === 'status' ? 'Actualizando…' : 'Confirmar'}</button><button className="admin-secondary min-h-11 rounded-lg px-4 text-sm font-semibold" disabled={mutation !== null} onClick={closeAction} type="button">Cancelar</button></div></AccessibleDialog> : null}
    {passwordTarget ? <AccessibleDialog busy={mutation !== null} onClose={closeAction} title={`Cambiar contraseña de ${passwordTarget.name}`} titleId="assistant-password-dialog-title"><AssistantPasswordForm disabled={mutation !== null} error={passwordError} fieldErrors={passwordFieldErrors} onChangePassword={onChangePassword}/></AccessibleDialog> : null}
    <section aria-labelledby="patient-accounts-title" className="admin-surface users-panel users-accounts"><div className="users-accounts-head"><span aria-hidden="true" className="users-accounts-icon"><UsersRound size={20}/></span><div className="min-w-0 flex-1"><h2 className="users-accounts-title" id="patient-accounts-title">Cuentas del portal de pacientes</h2><p className="users-accounts-text">Consulta las cuentas vinculadas a pacientes. Se cargan solo al abrir esta sección.</p></div><button aria-controls="patient-accounts-panel" aria-expanded={accountsOpen} className="admin-secondary min-h-11 rounded-lg px-4 text-sm font-semibold" onClick={() => setAccountsOpen(!accountsOpen)} type="button">{accountsOpen ? 'Ocultar cuentas de pacientes' : 'Ver cuentas de pacientes'}</button></div>
    {accountsOpen ? <div className="users-accounts-body" id="patient-accounts-panel"><Suspense fallback={<LoadingState/>}><PatientAccountsSection/></Suspense></div> : null}</section>
  </div>
}
