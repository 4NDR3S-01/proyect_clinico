import { isAxiosError } from 'axios'
import { SearchField } from '../../components/ui/SearchField'
import { ArrowLeft, ChevronRight, ClipboardList, LogIn, LogOut, MonitorCheck, SearchX } from 'lucide-react'
import { useRef, useState } from 'react'
import { EmptyState } from '../../components/states/EmptyState'
import { ErrorState } from '../../components/states/ErrorState'
import { LoadingState } from '../../components/states/LoadingState'
import { AccessibleDialog } from '../../components/ui/AccessibleDialog'
import { IncrementalList } from '../../components/ui/IncrementalList'
import { Pagination } from '../../components/ui/Pagination'
import { Notice } from '../../components/ui/Notice'
import './audit.css'
import { formatDateTime } from '../../utils/displayFormat'
import { getRecordedActions, getRecordedSessions, hideRecordedAction, type RecordedAction, type RecordedSession } from './auditService'
import { markClinicalQueriesStale, useClinicalQuery } from '../../services/clinicalQuery'
import { useClinicalViewState } from '../../services/clinicalViewState'
import { ChangeHistorySection } from './ChangeHistorySection'

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const timeOf = (value: string) => { const date = new Date(value.replace(' ', 'T')); return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('es-EC', { hour: '2-digit', minute: '2-digit', hour12: false }).format(date) }
type AuditState = { kind: 'loading' } | { kind: 'actions'; records: RecordedAction[] } | { kind: 'sessions'; records: RecordedSession[] } | { kind: 'error'; message: string }
const errorMessage = (error: unknown) => {
  if (isAxiosError(error)) {
    if (!error.response) return 'No fue posible comunicarse con el servidor.'
    const message = (error.response.data as { message?: unknown } | undefined)?.message
    if ([403, 404, 409, 422].includes(error.response.status) && typeof message === 'string' && message.trim()) return message
  }
  return 'No fue posible cargar la actividad del sistema.'
}

export function SystemActivityPage() {
  const [view, setView] = useState<'home' | 'actions' | 'sessions' | 'changes'>('home')
  const [search, setSearch] = useState('')
  const [date, setDate] = useClinicalViewState('audit.date', () => '')
  const [appliedDate, setAppliedDate] = useClinicalViewState('audit.appliedDate', () => '')
  const [confirm, setConfirm] = useState<RecordedAction | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  // Etapa 7.1 · el servidor pagina acciones y sesiones (solo filtra por fecha): la búsqueda y el módulo filtran la página recibida.
  const [page, setPage] = useState(1)
  const [recordSearch, setRecordSearch] = useState('')
  const [moduleFilter, setModuleFilter] = useState('')
  const pending = useRef(false)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const actionsQuery = useClinicalQuery(['audit', 'actions', appliedDate, page], (signal) => getRecordedActions({ fecha: appliedDate || undefined, page }, signal), { enabled: view === 'actions' })
  const sessionsQuery = useClinicalQuery(['audit', 'sessions', appliedDate, page], (signal) => getRecordedSessions({ fecha: appliedDate || undefined, page }, signal), { enabled: view === 'sessions' })
  const currentQuery = view === 'actions' ? actionsQuery : sessionsQuery
  const currentPage = view === 'actions' ? actionsQuery.data : view === 'sessions' ? sessionsQuery.data : undefined
  const state: AuditState = view === 'actions' && actionsQuery.data ? { kind: 'actions', records: actionsQuery.data.data }
    : view === 'sessions' && sessionsQuery.data ? { kind: 'sessions', records: sessionsQuery.data.data }
      : currentQuery.isError ? { kind: 'error', message: errorMessage(currentQuery.error) } : { kind: 'loading' }
  const load = async (): Promise<boolean> => {
    await markClinicalQueriesStale(['audit'])
    return (await currentQuery.refetch()).isSuccess
  }
  const close = () => { if (pending.current) return; setConfirm(null); setError(null); trigger.current?.focus() }
  const hide = async () => {
    if (!confirm || pending.current) return
    pending.current = true; setBusy(true); setError(null); setSuccess(null)
    try { const message = await hideRecordedAction(confirm.id); if (await load()) { setSuccess(message); setConfirm(null); trigger.current?.focus() } else setError('El cambio se confirmó, pero no fue posible actualizar las acciones.') }
    catch (cause) { setError(errorMessage(cause)) }
    finally { pending.current = false; setBusy(false) }
  }
  const term = normalize(recordSearch)
  const modules = state.kind === 'actions' ? [...new Set(state.records.map((record) => record.modulo))].sort((a, b) => a.localeCompare(b, 'es')) : []
  const visibleActions = state.kind === 'actions' ? state.records.filter((record) => (!moduleFilter || record.modulo === moduleFilter) && (!term || normalize(`${record.modulo} ${record.accion} ${record.usuario ?? ''} ${record.rol ?? ''} ${record.detalle ?? ''}`).includes(term))) : []
  const visibleSessions = state.kind === 'sessions' ? state.records.filter((record) => !term || normalize(`${record.accion} ${record.usuario ?? ''} ${record.rol ?? ''}`).includes(term)) : []
  const total = state.kind === 'actions' || state.kind === 'sessions' ? state.records.length : 0
  const shown = state.kind === 'actions' ? visibleActions.length : visibleSessions.length
  const localFilter = Boolean(term || (state.kind === 'actions' && moduleFilter))
  const switchView = (next: 'actions' | 'sessions') => { setView(next); setPage(1); setModuleFilter('') }
  const matches = (label: string) => label.toLocaleLowerCase('es').includes(search.trim().toLocaleLowerCase('es'))
  if (view === 'changes') return <div className="admin-reveal max-w-[1260px] space-y-6"><button className="admin-secondary inline-flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm font-semibold" onClick={() => setView('home')} type="button"><ArrowLeft aria-hidden="true" size={17}/>Volver a Configuración</button><ChangeHistorySection/></div>
  return <div className="admin-reveal max-w-[1260px] space-y-6"><header><p className="admin-kicker">Administración</p><h1 className="admin-page-title mt-1">Configuración</h1><p className="admin-body mt-1">Encuentra las herramientas disponibles para administrar el consultorio.</p></header>
    {view === 'home' ? <>
      <SearchField className="admin-surface relative max-w-xl rounded-[20px] p-4" id="settings-search" label="Buscar en configuración" onChange={(event) => setSearch(event.target.value)} placeholder="Buscar opciones disponibles" value={search}/>
      {matches('Actividad del sistema acciones registradas') || matches('Sesiones registradas') || matches('Historial de cambios valores anteriores nuevos') ? <section aria-labelledby="settings-activity-heading"><h2 className="mb-3 text-lg font-semibold text-ink-950" id="settings-activity-heading">Registro y seguimiento</h2><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {matches('Actividad del sistema acciones registradas') ? <button className="admin-surface admin-interactive flex min-h-28 items-center gap-4 rounded-[20px] p-5 text-left hover:border-clinic-300 hover:bg-clinic-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-clinic-600" onClick={() => setView('actions')} type="button"><span aria-hidden="true" className="admin-module-icon grid size-11 shrink-0 place-items-center rounded-xl"><ClipboardList size={21}/></span><span className="min-w-0 flex-1"><strong className="block text-base text-ink-950">Actividad del sistema</strong><small className="admin-muted mt-1 block text-sm">Consultar acciones registradas.</small></span><ChevronRight aria-hidden="true" className="shrink-0 text-clinic-600" size={18}/></button> : null}
        {matches('Sesiones registradas') ? <button className="admin-surface admin-interactive flex min-h-28 items-center gap-4 rounded-[20px] p-5 text-left hover:border-clinic-300 hover:bg-clinic-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-clinic-600" onClick={() => setView('sessions')} type="button"><span aria-hidden="true" className="admin-module-icon grid size-11 shrink-0 place-items-center rounded-xl"><MonitorCheck size={21}/></span><span className="min-w-0 flex-1"><strong className="block text-base text-ink-950">Sesiones</strong><small className="admin-muted mt-1 block text-sm">Consultar las sesiones registradas.</small></span><ChevronRight aria-hidden="true" className="shrink-0 text-clinic-600" size={18}/></button> : null}
        {matches('Historial de cambios valores anteriores nuevos') ? <button className="admin-surface admin-interactive flex min-h-28 items-center gap-4 rounded-[20px] p-5 text-left hover:border-clinic-300 hover:bg-clinic-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-clinic-600" onClick={() => setView('changes')} type="button"><span aria-hidden="true" className="admin-module-icon grid size-11 shrink-0 place-items-center rounded-xl"><ClipboardList size={21}/></span><span className="min-w-0 flex-1"><strong className="block text-base text-ink-950">Historial de cambios</strong><small className="admin-muted mt-1 block text-sm">Consultar valores anteriores y nuevos de los registros.</small></span><ChevronRight aria-hidden="true" className="shrink-0 text-clinic-600" size={18}/></button> : null}
      </div></section> : null}
      {!matches('Actividad del sistema acciones registradas') && !matches('Sesiones registradas') && !matches('Historial de cambios valores anteriores nuevos') ? <p className="admin-muted text-sm">No hay opciones que coincidan con la búsqueda.</p> : null}
    </> : <>
    <button className="admin-secondary inline-flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2" onClick={() => setView('home')} type="button"><ArrowLeft aria-hidden="true" size={17}/>Volver a Configuración</button>
    <div><p className="admin-kicker">Registro y seguimiento</p><h2 className="mt-2 text-xl font-semibold text-ink-950">{view === 'actions' ? 'Actividad del sistema' : 'Sesiones'}</h2><p className="admin-body mt-2">{view === 'actions' ? 'Consulta acciones registradas.' : 'Consulta sesiones registradas.'}</p></div>
    {success ? <Notice onDismiss={() => setSuccess(null)} tone="success">{success}</Notice> : null}
    {state.kind !== 'loading' && state.kind !== 'error' && currentQuery.isError ? <p className="text-sm text-red-700" role="alert">{errorMessage(currentQuery.error)} <button className="dashboard-retry" onClick={() => { void load() }} type="button">Reintentar</button></p> : null}
    <div className="audit-toolbar"><div className="audit-segment" role="group" aria-label="Vista de auditoría"><button aria-pressed={view === 'actions'} onClick={() => switchView('actions')} type="button">Acciones</button><button aria-pressed={view === 'sessions'} onClick={() => switchView('sessions')} type="button">Sesiones</button></div><label className="audit-field">Fecha<input className="admin-input mt-1 text-sm" onChange={(event) => setDate(event.target.value)} type="date" value={date}/></label><button className="admin-secondary audit-button" onClick={() => { setPage(1); setAppliedDate(date) }} type="button">Aplicar fecha</button>{appliedDate ? <button className="admin-ghost audit-button" onClick={() => { setDate(''); setPage(1); setAppliedDate('') }} type="button">Quitar fecha</button> : null}<span className="audit-scope">{appliedDate ? `Registros del ${appliedDate.split('-').reverse().join('/')}` : 'Registros más recientes'}</span></div>{state.kind === 'actions' || state.kind === 'sessions' ? total ? <div className="audit-filters"><SearchField autoComplete="off" className="audit-search" id="audit-record-search" label="Buscar en los registros" maxLength={120} onChange={(event) => setRecordSearch(event.target.value)} placeholder="Usuario, módulo, acción o detalle" value={recordSearch}/>{state.kind === 'actions' ? <div className="audit-module"><label className="admin-meta text-xs font-semibold" htmlFor="audit-module-filter">Módulo</label><select className="admin-input mt-1 w-full text-sm" id="audit-module-filter" onChange={(event) => setModuleFilter(event.target.value)} value={moduleFilter}><option value="">Todos</option>{modules.map((module) => <option key={module} value={module}>{module}</option>)}</select></div> : null}{localFilter ? <p className="audit-count" role="status">Mostrando <strong>{shown}</strong> de {total} registros de esta página.</p> : null}</div> : null : null}
    {state.kind === 'loading' ? <LoadingState/> : state.kind === 'error' ? <ErrorState description={state.message} onRetry={() => { void load() }}/> : <section aria-label={state.kind === 'actions' ? 'Acciones registradas' : 'Sesiones registradas'} className="admin-surface audit-panel">{state.records.length === 0 ? <EmptyState description="Sin registros para esta vista y fecha." icon={ClipboardList} title="Sin actividad registrada"/> : state.kind === 'actions' ? localFilter && !visibleActions.length ? <div className="audit-empty"><SearchX aria-hidden="true" size={22}/><p>Ningún registro coincide con la búsqueda.</p></div> : <IncrementalList className="audit-list" items={visibleActions} renderItem={(record) => <li className="audit-row" key={record.id}><time className="audit-time" dateTime={record.created_at}>{timeOf(record.created_at)}</time><div className="audit-body"><p className="audit-title">{record.modulo} · {record.accion}</p><p className="audit-meta"><span>{record.usuario ?? 'Usuario no disponible'}</span><span className="audit-role">{record.rol ?? 'Rol no disponible'}</span><span>{formatDateTime(record.created_at)}</span></p>{record.detalle ? <p className="audit-detail">{record.detalle}</p> : null}</div><button className="admin-secondary audit-button audit-hide" onClick={(event) => { trigger.current = event.currentTarget; setConfirm(record) }} type="button">Ocultar de la vista</button></li>}/> : localFilter && !visibleSessions.length ? <div className="audit-empty"><SearchX aria-hidden="true" size={22}/><p>Ningún registro coincide con la búsqueda.</p></div> : <IncrementalList className="audit-list" items={visibleSessions} renderItem={(record) => <li className="audit-row" key={record.id}><time className="audit-time" dateTime={record.created_at}>{timeOf(record.created_at)}</time><div className="audit-body"><p className="audit-title"><span aria-hidden="true" className="audit-session-icon">{/logout|cerr|salid/i.test(record.accion) ? <LogOut size={14}/> : <LogIn size={14}/>}</span>{record.accion}</p><p className="audit-meta"><span>{record.usuario ?? 'Usuario no disponible'}</span><span className="audit-role">{record.rol ?? 'Rol no disponible'}</span><span>{formatDateTime(record.created_at)}</span></p></div></li>}/>}{currentPage && currentPage.last_page > 1 ? <Pagination className="audit-pagination" hasNext={Boolean(currentPage.next_page_url)} hasPrevious={Boolean(currentPage.prev_page_url)} label={view === 'actions' ? 'Páginas de acciones' : 'Páginas de sesiones'} lastPage={currentPage.last_page} onNext={() => setPage(currentPage.current_page + 1)} onPrevious={() => setPage(currentPage.current_page - 1)} page={currentPage.current_page} summary={`${currentPage.total} registros en total`}/> : null}</section>}
    {confirm ? <AccessibleDialog busy={busy} onClose={close} title="Ocultar acción de la vista" titleId="hide-action-title"><p className="admin-body text-sm">¿Ocultar esta acción de la vista? El backend conserva el registro y cambia su visibilidad.</p>{error ? <p className="mt-4 text-sm text-red-700" role="alert">{error}</p> : null}<div className="mt-6 flex gap-3"><button className="admin-primary min-h-11 rounded-lg px-4 text-sm font-semibold disabled:opacity-60" data-dialog-initial disabled={busy} onClick={() => { void hide() }} type="button">{busy ? 'Actualizando…' : 'Confirmar'}</button><button className="admin-secondary min-h-11 rounded-lg px-4 text-sm font-semibold" disabled={busy} onClick={close} type="button">Volver</button></div></AccessibleDialog> : null}
    </>}
  </div>
}
