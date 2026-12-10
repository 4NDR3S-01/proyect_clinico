import { Plus, UsersRound } from 'lucide-react'
import { isAxiosError } from 'axios'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ZodError } from 'zod'
import { EmptyState } from '../../components/states/EmptyState'
import { ErrorState } from '../../components/states/ErrorState'
import { LoadingState } from '../../components/states/LoadingState'
import { AccessibleDialog } from '../../components/ui/AccessibleDialog'
import { Button } from '../../components/ui/Button'
import { Notice } from '../../components/ui/Notice'
import { Pagination } from '../../components/ui/Pagination'
import { SearchField } from '../../components/ui/SearchField'
import { createPatient, getPatients, type CreatePatientPayload, type PatientPage } from './patientService'
import { patientLoadError } from './patientLoadError'
import { PatientCreateForm } from './PatientCreateForm'
import { PatientDirectoryList } from './PatientDirectoryList'
import { hasPatientDraft, missingPatientData } from './patientDisplay'
import { invalidateClinicalQueries, markClinicalQueriesStale, useClinicalQuery } from '../../services/clinicalQuery'
import { useClinicalViewState } from '../../services/clinicalViewState'
import { pluralize } from '../../utils/plural'
import { coversAllFields, FIELD_ERRORS_SUMMARY, serverFieldErrors, type ServerFieldErrors } from '../../utils/serverValidation'
import { patientFormFields, type CreatePatientFormValues } from './createPatientSchema'
import { applyFormat, titleCaseSearch } from '../../utils/personFormat'
import './patients.css'

type PatientsState = { kind: 'loading' } | { kind: 'ready'; page: PatientPage } | { kind: 'error'; message: string }

const isTypingTarget = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

export function PatientsPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const [createOpen, setCreateOpen] = useState(() => location.state?.dashboardAction === 'registrar-paciente')
  const [createError, setCreateError] = useState<string | null>(null)
  const [createFieldErrors, setCreateFieldErrors] = useState<ServerFieldErrors | null>(null)
  const [draft, setDraft] = useState<CreatePatientFormValues | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [createdId, setCreatedId] = useState<string | null>(null)
  const [search, setSearch] = useClinicalViewState('patients.search', () => '')
  const [page, setPage] = useClinicalViewState('patients.page', () => 1)
  const [onlyIncomplete, setOnlyIncomplete] = useClinicalViewState('patients.incomplete', () => false)
  const [debouncedSearch, setDebouncedSearch] = useState(search.trim())
  const submitPending = useRef(false)
  const createTrigger = useRef<HTMLButtonElement>(null)
  const searchInput = useRef<HTMLInputElement>(null)
  const readCreateValues = useRef<(() => CreatePatientFormValues) | null>(null)
  const registerCreateReader = useCallback((read: (() => CreatePatientFormValues) | null) => { readCreateValues.current = read }, [])

  useEffect(() => {
    if (location.state?.dashboardAction !== 'registrar-paciente') return
    navigate(location.pathname, { replace: true, state: null })
  }, [location.pathname, location.state, navigate])

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [search])

  // Atajo «/»: lleva el foco al buscador cuando no se está escribiendo en otro campo ni hay un diálogo abierto.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event.target) || document.querySelector('[role="dialog"]')) return
      event.preventDefault()
      searchInput.current?.focus()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  const query = useClinicalQuery(['patients', debouncedSearch, page], (signal) => getPatients({ ...(debouncedSearch ? { buscar: debouncedSearch } : {}), page }, signal))
  const state: PatientsState = search.trim() !== debouncedSearch ? { kind: 'loading' }
    : query.data ? { kind: 'ready', page: query.data }
      : query.isError ? { kind: 'error', message: patientLoadError(query.error) } : { kind: 'loading' }
  const load = () => { void query.refetch() }

  const closeCreate = () => {
    if (submitPending.current) return
    // Lo escrito y no guardado se conserva en memoria hasta registrar o descartar (no se pierde con Escape).
    const values = readCreateValues.current?.()
    setDraft(hasPatientDraft(values) ? values : null)
    setCreateOpen(false)
    setCreateError(null)
    setCreateFieldErrors(null)
    createTrigger.current?.focus()
  }

  const onCreate = async (values: CreatePatientPayload): Promise<boolean> => {
    if (submitPending.current) return false
    submitPending.current = true
    setCreateError(null)
    setCreateFieldErrors(null)
    setSuccess(null)
    try {
      const result = await createPatient(values)
      setSuccess(result.message)
      setCreatedId(result.patient.id)
      submitPending.current = false
      readCreateValues.current = null
      setDraft(null)
      closeCreate()
      setSearch('')
      setPage(1)
      setOnlyIncomplete(false)
      void markClinicalQueriesStale(['patients'])
      void invalidateClinicalQueries(['patients', '', 1])
      void markClinicalQueriesStale(['dashboard-report'])
      void markClinicalQueriesStale(['reports'])
      return true
    } catch (error) {
      if (error instanceof ZodError) {
        setCreateError('La respuesta del servidor no permite verificar el registro. Revisa el listado antes de intentarlo de nuevo.')
        void invalidateClinicalQueries(['patients'])
      } else if (isAxiosError(error) && !error.response) {
        setCreateError('No fue posible comunicarse con el servidor. Inténtalo de nuevo.')
      } else if (isAxiosError(error) && error.response?.status === 422) {
        const message = (error.response.data as { message?: unknown } | undefined)?.message
        const fieldErrors = serverFieldErrors(error)
        setCreateFieldErrors(fieldErrors)
        setCreateError(coversAllFields(fieldErrors, patientFormFields) ? FIELD_ERRORS_SUMMARY : typeof message === 'string' && message.trim() ? message : 'Revisa los datos del paciente.')
      } else if (isAxiosError(error) && error.response) {
        setCreateError(`El servidor respondió con HTTP ${error.response.status}. No se pudo registrar el paciente.`)
      } else {
        setCreateError('No fue posible verificar el registro del paciente.')
      }
      return false
    } finally {
      submitPending.current = false
    }
  }

  const ready = state.kind === 'ready' ? state.page : null
  const incompleteCount = ready ? ready.data.filter((patient) => missingPatientData(patient).length > 0).length : 0
  const visible = ready ? (onlyIncomplete ? ready.data.filter((patient) => missingPatientData(patient).length > 0) : ready.data) : []
  const firstShown = ready ? (ready.current_page - 1) * ready.per_page + 1 : 0

  return (
    <div className="admin-reveal patients-page max-w-[1330px]">
      <header className="patients-header">
        <div className="min-w-0">
          <p className="admin-kicker">Registro clínico</p>
          <h1 className="admin-page-title mt-2">Pacientes</h1>
          <p className="admin-body mt-1">Busca un paciente para abrir su expediente o registra uno nuevo.</p>
        </div>
        <Button aria-controls={createOpen ? 'patient-create-panel' : undefined} aria-expanded={createOpen} aria-haspopup="dialog" className="patients-header-action" onClick={() => { if (submitPending.current) return; if (createOpen) closeCreate(); else { setSuccess(null); setCreateOpen(true) } }} ref={createTrigger}><Plus aria-hidden="true" size={18}/>Registrar paciente</Button>
      </header>
      {success ? <Notice className="admin-reveal mb-5" dismissLabel="Cerrar confirmación" onDismiss={() => setSuccess(null)} tone="success">{success}</Notice> : null}
      {createOpen ? <AccessibleDialog description="Registra los datos de identificación y contacto. El código del paciente lo asigna el sistema." onClose={closeCreate} title="Registrar paciente" titleId="create-patient-title"><PatientCreateForm draft={draft} error={createError} fieldErrors={createFieldErrors} onCancel={closeCreate} onCreate={onCreate} onDiscardDraft={() => setDraft(null)} registerValuesReader={registerCreateReader}/></AccessibleDialog> : null}

      <section aria-label="Directorio de pacientes" className="admin-surface patients-directory">
        <div className="patients-toolbar">
          <SearchField aria-keyshortcuts="/" className="patients-search" id="patient-search" label="Buscar pacientes" maxLength={255} onChange={(event) => { applyFormat(event.target, titleCaseSearch); setSearch(event.target.value); setPage(1); setCreatedId(null) }} placeholder="Nombre, cédula o código" ref={searchInput} value={search}/>
          {ready && ready.data.length > 0 ? (
            <div className="patients-page-filter">
              {/* Los contadores cuentan solo la página recibida; el total global es el de «patients-summary». */}
              <span aria-hidden="true" className="patients-page-filter-caption">En esta página</span>
              <div aria-label="Mostrar pacientes de esta página" className="patients-segmented" role="group">
                <button aria-pressed={!onlyIncomplete} onClick={() => setOnlyIncomplete(false)} type="button">Todos <span className="patients-segmented-count">{ready.data.length}</span></button>
                <button aria-pressed={onlyIncomplete} onClick={() => setOnlyIncomplete(true)} type="button"><span aria-hidden="true" className="patients-flag"/>Datos incompletos <span className="patients-segmented-count">{incompleteCount}</span></button>
              </div>
            </div>
          ) : null}
        </div>
        {ready && ready.data.length > 0 ? (
          <div className="patients-summary">
            <p className="admin-muted text-sm">{pluralize(ready.total, 'paciente encontrado', 'pacientes encontrados')} en el sistema.</p>
            {onlyIncomplete ? <p className="admin-meta text-sm">Filtro aplicado solo a los pacientes de esta página.</p> : null}
            {query.isFetching ? <p className="patients-refreshing" role="status"><span aria-hidden="true" className="admin-spinner"/>Actualizando pacientes…</p> : null}
          </div>
        ) : null}
        {query.isError && ready ? <Notice className="patients-inline-notice" tone="error">{patientLoadError(query.error)} <button className="patients-inline-action" onClick={load} type="button">Reintentar</button></Notice> : null}
        {state.kind === 'loading' ? <div className="patients-state"><LoadingState label="Cargando información…" rows={6}/></div> : null}
        {state.kind === 'error' ? <div className="patients-state"><ErrorState description={state.message} onRetry={load}/></div> : null}
        {ready && ready.data.length === 0 ? (
          <div className="patients-state">
            <EmptyState action={search.trim() ? <Button onClick={() => { setSearch(''); setPage(1); searchInput.current?.focus() }} variant="secondary">Limpiar búsqueda</Button> : undefined} description={search.trim() ? 'Prueba con otro nombre, cédula o código de paciente.' : 'Cuando registres un paciente aparecerá en este directorio.'} icon={UsersRound} title={search.trim() ? 'Ningún paciente coincide con la búsqueda.' : 'No hay pacientes registrados.'}/>
          </div>
        ) : null}
        {ready && ready.data.length > 0 ? (
          <>
            {visible.length > 0 ? <PatientDirectoryList highlightId={createdId} patients={visible}/> : <p className="patients-filter-empty">Todos los pacientes de esta página tienen sus datos completos. <button className="patients-inline-action" onClick={() => setOnlyIncomplete(false)} type="button">Ver todos</button></p>}
            <Pagination className="patients-pagination" hasNext={Boolean(ready.next_page_url)} hasPrevious={Boolean(ready.prev_page_url)} label="Páginas de pacientes" lastPage={ready.last_page} onNext={() => { setPage(ready.current_page + 1) }} onPrevious={() => { setPage(ready.current_page - 1) }} page={ready.current_page} summary={`Mostrando ${firstShown}–${firstShown + ready.data.length - 1} de ${ready.total}`}/>
          </>
        ) : null}
      </section>
    </div>
  )
}
