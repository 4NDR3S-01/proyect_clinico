import { ClipboardList, MoreVertical, Pencil, Plus, RotateCcw, SlidersHorizontal, Trash2, Wallet } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { EmptyState } from '../../components/states/EmptyState'
import { ErrorState } from '../../components/states/ErrorState'
import { LoadingState } from '../../components/states/LoadingState'
import { AccessibleDialog } from '../../components/ui/AccessibleDialog'
import { IncrementalList } from '../../components/ui/IncrementalList'
import { Pagination } from '../../components/ui/Pagination'
import { Button } from '../../components/ui/Button'
import { Notice } from '../../components/ui/Notice'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { formatCurrency, formatDate } from '../../utils/displayFormat'
import { useAuth } from '../auth/authContext'
import { createActivity, deleteActivity, getActivityPage, getActivityTotal, updateActivity, type Activity, type ActivityPayload, type ActivityUpdate } from './activityService'
import { ActivityForm } from './ActivityForm'
import { activityErrorMessage as errorMessage, activityInitials, activityName, periodLabel, periodParams, type PeriodKind } from './activityDisplay'
import { markClinicalQueriesStale, useClinicalQuery } from '../../services/clinicalQuery'
import { useClinicalViewState } from '../../services/clinicalViewState'
import './activities.css'
import { PatientRecordLink } from '../patients/PatientRecordLink'

type Dialog = { kind: 'create' | 'edit' | 'delete'; record?: Activity }

function actionMenuPosition(anchor: HTMLElement) {
  const rect = anchor.getBoundingClientRect()
  const width = 160
  const height = 96
  const gap = 6
  return {
    left: Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8)),
    top: Math.max(8, Math.min(rect.bottom + gap + height <= window.innerHeight - 8 ? rect.bottom + gap : rect.top - height - gap, window.innerHeight - height - 8)),
  }
}

export function ActivitiesPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const doctor = user?.role === 'doctora'
  const now = new Date()
  const [period, setPeriod] = useClinicalViewState<PeriodKind>('activities.period', () => 'mes')
  const [date, setDate] = useClinicalViewState('activities.date', () => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`)
  const [month, setMonth] = useClinicalViewState('activities.month', () => String(now.getMonth() + 1))
  const [year, setYear] = useClinicalViewState('activities.year', () => String(now.getFullYear()))
  const [code, setCode] = useClinicalViewState('activities.code', () => '')
  const [query, setQuery] = useClinicalViewState('activities.query', () => periodParams('mes', date, month, year, ''))
  // Etapa 7.1 · paginación del servidor (20 por página); cambiar de filtro vuelve a la primera página.
  const [page, setPage] = useClinicalViewState('activities.page', () => 1)
  const [dialog, setDialog] = useState<Dialog | null>(() => doctor && location.state?.dashboardAction === 'registrar-actividad' ? { kind: 'create' } : null)
  const [dialogClosing, setDialogClosing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 })
  const menuTrigger = useRef<HTMLButtonElement | null>(null)
  const recordsCard = useRef<HTMLElement | null>(null)
  const recordsScroll = useRef<HTMLDivElement | null>(null)
  const recordsContent = useRef<HTMLDivElement | null>(null)
  const totalCard = useRef<HTMLElement | null>(null)
  const savedScrollTop = useRef<number | null>(null)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const restoreFocus = useRef(false)
  const [recordsMaxHeight, setRecordsMaxHeight] = useState<number | null>(null)
  const pendingMutation = useRef(false)
  const trigger = useRef<HTMLElement | null>(null)
  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current) }, [])
  useEffect(() => {
    if (dialog || !restoreFocus.current) return
    restoreFocus.current = false
    const target = trigger.current?.isConnected ? trigger.current : document.querySelector<HTMLElement>('[data-activity-create-trigger]')
    target?.focus()
  }, [dialog])
  useEffect(() => {
    if (location.state?.dashboardAction !== 'registrar-actividad' || !doctor) return
    navigate(location.pathname, { replace: true, state: null })
  }, [doctor, location.pathname, location.state, navigate])
  useEffect(() => {
    if (!openMenuId) return
    const closeOnOutsideClick = (event: PointerEvent) => {
      const target = event.target as Node
      const popover = document.querySelector('[data-activity-menu-popover]')
      if (!menuTrigger.current?.contains(target) && !popover?.contains(target)) setOpenMenuId(null)
    }
    document.addEventListener('pointerdown', closeOnOutsideClick)
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick)
  }, [openMenuId])
  const recordsQuery = useClinicalQuery(['activities', query.list, page], (signal) => getActivityPage({ ...query.list, page }, signal))
  const pageData = recordsQuery.data
  // Si una eliminación deja vacía la última página, se pasa a la nueva última página que informa el servidor.
  useEffect(() => { if (pageData && page > pageData.last_page) setPage(pageData.last_page) }, [page, pageData, setPage])
  const totalQuery = useClinicalQuery(['activities-total', query.total], (signal) => getActivityTotal(query.total, signal))
  useLayoutEffect(() => {
    if (!recordsQuery.data || savedScrollTop.current === null) return
    if (recordsScroll.current) recordsScroll.current.scrollTop = savedScrollTop.current
    savedScrollTop.current = null
  }, [recordsQuery.data])
  useEffect(() => {
    if (!recordsQuery.data?.data.length || !recordsContent.current || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const animation = recordsContent.current.animate?.([{ opacity: 0.65 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' })
    return () => animation?.cancel()
  }, [recordsQuery.data])
  useEffect(() => {
    if (!totalQuery.data || !totalCard.current || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const animation = totalCard.current.animate?.([{ opacity: 0.7 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' })
    return () => animation?.cancel()
  }, [totalQuery.data])
  useLayoutEffect(() => {
    if (!recordsQuery.data?.data.length) return
    const updateHeight = () => {
      if (window.innerWidth < 768 || !recordsCard.current) { setRecordsMaxHeight(null); return }
      setRecordsMaxHeight(Math.max(320, Math.floor(window.innerHeight - recordsCard.current.getBoundingClientRect().top - 24)))
    }
    updateHeight()
    window.addEventListener('resize', updateHeight)
    return () => window.removeEventListener('resize', updateHeight)
  }, [recordsQuery.data, totalQuery.data, period, success])
  useEffect(() => {
    if (!openMenuId) return
    const reposition = () => {
      const anchor = menuTrigger.current
      const scroller = anchor?.closest('[data-activity-scroll]')
      if (!anchor?.isConnected || !scroller) { setOpenMenuId(null); return }
      const anchorRect = anchor.getBoundingClientRect()
      const scrollRect = scroller.getBoundingClientRect()
      if (anchorRect.bottom <= scrollRect.top || anchorRect.top >= scrollRect.bottom) { setOpenMenuId(null); return }
      setMenuPosition(actionMenuPosition(anchor))
    }
    window.addEventListener('scroll', reposition, true)
    window.addEventListener('resize', reposition)
    return () => { window.removeEventListener('scroll', reposition, true); window.removeEventListener('resize', reposition) }
  }, [openMenuId])
  const onMenuKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setOpenMenuId(null); menuTrigger.current?.focus(); return }
    if (!openMenuId || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const items = Array.from(document.querySelectorAll<HTMLElement>('[data-activity-menu-popover] [role=menuitem]'))
    const current = items.indexOf(document.activeElement as HTMLElement)
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : event.key === 'ArrowDown' ? (current + 1) % items.length : (current - 1 + items.length) % items.length
    items[next]?.focus()
  }
  // Un mismo fallo de conexión deja en error el total y el listado: cualquier «Reintentar» recupera ambos.
  const retryFailed = () => { if (totalQuery.isError) void totalQuery.refetch(); if (recordsQuery.isError) void recordsQuery.refetch() }
  const load = async (): Promise<boolean> => {
    await Promise.all([markClinicalQueriesStale(['activities']), markClinicalQueriesStale(['activities-total'])])
    const [records, total] = await Promise.all([recordsQuery.refetch(), totalQuery.refetch()])
    return records.isSuccess && total.isSuccess
  }
  const openDialog = (next: Dialog, element: HTMLElement) => { trigger.current = element; setActionError(null); setDialogClosing(false); setDialog(next) }
  const finishDialogClose = () => { closeTimer.current = null; restoreFocus.current = true; setDialog(null); setDialogClosing(false); setActionError(null) }
  const beginDialogClose = () => {
    if (dialogClosing || closeTimer.current) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { finishDialogClose(); return }
    setDialogClosing(true)
    closeTimer.current = setTimeout(finishDialogClose, 270)
  }
  const closeDialog = () => { if (!pendingMutation.current) beginDialogClose() }
  const rememberScroll = () => { savedScrollTop.current = recordsScroll.current?.scrollTop ?? null }
  const mutate = async (values?: ActivityUpdate) => {
    if (!dialog || dialogClosing || pendingMutation.current) return
    pendingMutation.current = true; setBusy(true); setActionError(null)
    try {
      let message: string
      if (dialog.kind === 'create' && values) message = await createActivity(values as ActivityPayload)
      else if (dialog.kind === 'edit' && dialog.record && values) message = await updateActivity(dialog.record.id, values)
      else if (dialog.kind === 'delete' && dialog.record) message = await deleteActivity(dialog.record.id)
      else return
      void markClinicalQueriesStale(['cash'])
      void markClinicalQueriesStale(['dashboard-report'])
      void markClinicalQueriesStale(['reports'])
      if (await load()) { setSuccess(message); beginDialogClose() }
      else setActionError('El cambio se confirmó, pero no fue posible actualizar las actividades. Reintenta la consulta.')
    } catch (cause) { setActionError(errorMessage(cause)) }
    finally { pendingMutation.current = false; setBusy(false) }
  }
  const selectedMenuRecord = recordsQuery.data?.data.find((record) => record.id === openMenuId)
  const filtersPending = JSON.stringify(periodParams(period, date, month, year, code)) !== JSON.stringify(query)
  const records = recordsQuery.data?.data
  const periods = [['dia', 'Día'], ['semana', 'Semana'], ['mes', 'Mes'], ['anio', 'Año']] as const
  return <div className="admin-reveal activities-page">
    <header className="activities-header">
      <div className="min-w-0"><p className="admin-kicker">Gestión clínica</p><h1 className="admin-page-title mt-1">Actividades</h1><p className="admin-body mt-1">Procedimientos y servicios registrados por paciente, con su valor y la cita vinculada.</p></div>
      {doctor ? <Button data-activity-create-trigger onClick={(event) => openDialog({ kind: 'create' }, event.currentTarget)}><Plus aria-hidden="true" size={18}/>Registrar actividad</Button> : null}
    </header>
    {success ? <Notice className="admin-reveal" onDismiss={() => setSuccess(null)} tone="success">{success}</Notice> : null}
    <section aria-label="Filtros de actividades" className="admin-surface activities-filters">
      <div aria-label="Período" className="activities-periods" role="group">
        {periods.map(([value, label]) => <button aria-pressed={period === value} className="activities-period" key={value} onClick={() => setPeriod(value)} type="button">{label}</button>)}
      </div>
      <div className="activities-filter-fields">
        {period === 'dia' || period === 'semana' ? <label className="activity-filter-enter activities-filter-field activities-filter-date"><span className="admin-field-label">{period === 'dia' ? 'Fecha del día' : 'Fecha de la semana'}</span><input className="admin-input mt-1.5 w-full text-sm" onChange={(event) => setDate(event.target.value)} type="date" value={date}/></label> : null}
        {period === 'mes' ? <label className="activity-filter-enter activities-filter-field activities-filter-month"><span className="admin-field-label">Mes</span><select className="admin-input mt-1.5 w-full text-sm" onChange={(event) => setMonth(event.target.value)} value={month}>{Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>{new Intl.DateTimeFormat('es-EC', { month: 'long' }).format(new Date(2000, index, 1))}</option>)}</select></label> : null}
        {period === 'mes' || period === 'anio' ? <label className="activity-filter-enter activities-filter-field activities-filter-year"><span className="admin-field-label">Año</span><input className="admin-input mt-1.5 w-full text-sm" onChange={(event) => setYear(event.target.value)} type="number" value={year}/></label> : null}
        <label className="activities-filter-field activities-filter-code"><span className="admin-field-label">Código para filtrar</span><input aria-label="Código de paciente para filtrar" className="admin-input mt-1.5 w-full text-sm" onChange={(event) => setCode(event.target.value)} placeholder="Ej. 001" value={code}/></label>
        <div className="activities-filter-actions">
          <Button onClick={() => { if ((period === 'dia' || period === 'semana') && !date) return; if ((period === 'mes' || period === 'anio') && (!year || (period === 'mes' && !month))) return; rememberScroll(); setPage(1); setQuery(periodParams(period, date, month, year, code)) }}><SlidersHorizontal aria-hidden="true" size={16}/>Aplicar filtros</Button>
          <Button onClick={() => { rememberScroll(); const today = new Date(); const currentDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`; const currentMonth = String(today.getMonth() + 1); const currentYear = String(today.getFullYear()); setPeriod('mes'); setDate(currentDate); setMonth(currentMonth); setYear(currentYear); setCode(''); setPage(1); setQuery(periodParams('mes', currentDate, currentMonth, currentYear, '')) }} variant="ghost"><RotateCcw aria-hidden="true" size={15}/>Limpiar filtros</Button>
        </div>
      </div>
    </section>
    {totalQuery.data ? <section aria-label="Total económico del período" className="admin-surface activities-total" ref={totalCard}>
      <span aria-hidden="true" className="activities-total-icon"><Wallet size={20}/></span>
      <div className="min-w-0"><p className="admin-kicker">Total general del período</p><p className="activities-total-note">Incluye todas las actividades del período, aunque filtres por paciente.</p></div>
      <p className="activities-total-amount">{formatCurrency(totalQuery.data.total)}</p>
    </section> : totalQuery.isError ? <ErrorState description={errorMessage(totalQuery.error)} onRetry={retryFailed}/> : <LoadingState label="Cargando total del período…"/>}
    {records ? records.length === 0 ? <EmptyState action={doctor ? <Button onClick={(event) => openDialog({ kind: 'create' }, event.currentTarget)} variant="secondary"><Plus aria-hidden="true" size={16}/>Registrar una actividad</Button> : undefined} description="Sin registros para los filtros seleccionados." icon={ClipboardList} title="Sin actividades en esta vista."/> : <section aria-label="Actividades registradas" className="admin-surface activities-records" ref={recordsCard} style={recordsMaxHeight === null ? undefined : { maxHeight: recordsMaxHeight }}>
      <div className="activities-records-head">
        <div className="min-w-0"><h2 className="activities-records-title">Registros</h2><p className="activities-records-period">Período consultado: {periodLabel(query.total)}{query.list.codigo_paciente ? ` · Código ${query.list.codigo_paciente}` : ''}</p></div>
        <div className="activities-records-meta">{filtersPending ? <span className="activities-pending" role="status">Cambios sin aplicar</span> : null}<p className="activities-count">{pageData!.total} {pageData!.total === 1 ? 'actividad' : 'actividades'}</p></div>
      </div>
      <div aria-hidden="true" className="activities-columns"><span>Paciente</span><span>Actividad</span><span>Fecha</span><span className="activities-col-price">Precio</span><span/></div>
      <div aria-label="Lista de actividades" className="activities-scroll" data-activity-scroll ref={recordsScroll} role="region" tabIndex={0}>
        <div ref={recordsContent}><IncrementalList className="activities-list" items={records} renderItem={(record) => <li className={`activities-row${doctor ? '' : ' activities-row-readonly'}`} key={record.id}>
          <div className="activities-patient">
            <span aria-hidden="true" className={`activities-avatar${record.paciente ? '' : ' activities-avatar-empty'}`}>{activityInitials(record)}</span>
            <div className="min-w-0"><p className="activities-patient-name">{activityName(record)}</p><p className="activities-patient-meta">{record.paciente ? `Código: ${record.paciente.codigo_paciente}` : record.agenda?.nombre_reserva ? 'Reserva' : 'Sin paciente registrado'}</p>{record.paciente ? <PatientRecordLink name={activityName(record)} patientId={record.paciente_id}/> : null}</div>
          </div>
          <div className="activities-detail"><p className="activities-name">{record.actividad}</p><StatusBadge className="activities-link" tone={record.agenda_id ? 'ready' : 'pending'}>{record.agenda_id ? 'Vinculada a cita' : 'Sin cita vinculada'}</StatusBadge></div>
          <p className="activities-date">{formatDate(record.fecha)}</p>
          <strong className="activities-price-value">{formatCurrency(record.precio)}</strong>
          {doctor ? <div className="activities-menu-cell" data-activity-menu>
            <button aria-expanded={openMenuId === record.id} aria-haspopup="menu" aria-label={`Opciones de actividad para ${activityName(record)}`} className="activities-menu-trigger" data-menu-trigger onClick={(event) => { const button = event.currentTarget; if (openMenuId === record.id) { setOpenMenuId(null); return } menuTrigger.current = button; setMenuPosition(actionMenuPosition(button)); setOpenMenuId(record.id) }} onKeyDown={onMenuKeyDown} type="button"><MoreVertical aria-hidden="true" size={18}/></button>
          </div> : null}
        </li>}/></div>
      </div>
      {/* Total del servidor para TODO el filtro aplicado (incluido el código de paciente), no la suma de esta página. */}
      <div className="activities-query-total"><span>Total de la consulta</span><strong className="activities-price-value">{formatCurrency(pageData!.total_precio)}</strong></div>
      {pageData!.last_page > 1 ? <Pagination className="activities-pagination" hasNext={Boolean(pageData!.next_page_url)} hasPrevious={Boolean(pageData!.prev_page_url)} label="Páginas de actividades" lastPage={pageData!.last_page} onNext={() => { setPage(pageData!.current_page + 1) }} onPrevious={() => { setPage(pageData!.current_page - 1) }} page={pageData!.current_page} summary={`Mostrando ${(pageData!.current_page - 1) * pageData!.per_page + 1}–${(pageData!.current_page - 1) * pageData!.per_page + records.length} de ${pageData!.total}`}/> : null}
    </section> : recordsQuery.isError ? <ErrorState description={errorMessage(recordsQuery.error)} onRetry={retryFailed}/> : <LoadingState label="Cargando actividades…" rows={5}/>}
    {totalQuery.data && totalQuery.isError ? <p className="text-sm text-red-700" role="alert">No fue posible actualizar el total. <button className="dashboard-retry" onClick={() => { void totalQuery.refetch() }} type="button">Reintentar</button></p> : null}
    {recordsQuery.data && recordsQuery.isError ? <p className="text-sm text-red-700" role="alert">No fue posible actualizar las actividades. <button className="dashboard-retry" onClick={() => { void recordsQuery.refetch() }} type="button">Reintentar</button></p> : null}
    {doctor && selectedMenuRecord ? createPortal(<div className="activities-menu" data-activity-menu-popover onKeyDown={onMenuKeyDown} role="menu" style={menuPosition}>
      <button className="activities-menu-item" onClick={() => { const anchor = menuTrigger.current; setOpenMenuId(null); if (anchor) openDialog({ kind: 'edit', record: selectedMenuRecord }, anchor) }} role="menuitem" type="button"><Pencil aria-hidden="true" size={15}/>Editar</button>
      <button className="activities-menu-item activities-menu-danger" onClick={() => { const anchor = menuTrigger.current; setOpenMenuId(null); if (anchor) openDialog({ kind: 'delete', record: selectedMenuRecord }, anchor) }} role="menuitem" type="button"><Trash2 aria-hidden="true" size={15}/>Eliminar</button>
    </div>, document.body) : null}
    {dialog ? <AccessibleDialog busy={busy || dialogClosing} compact={dialog.kind === 'delete'} onClose={closeDialog} title={dialog.kind === 'create' ? 'Registrar actividad' : dialog.kind === 'edit' ? 'Editar actividad' : 'Eliminar actividad'} titleId="activity-dialog-title"><div data-activities-dialog data-closing={dialogClosing ? 'true' : undefined}>{dialog.kind === 'delete' && dialog.record ? <div>
      <p className="admin-body text-sm">Revisa la actividad antes de eliminarla. Esta acción no se puede deshacer.</p>
      <div className="activities-delete-card">
        <div className="activities-patient"><span aria-hidden="true" className="activities-avatar">{activityInitials(dialog.record)}</span><div className="min-w-0"><p className="activities-patient-name">{activityName(dialog.record)}</p><p className="activities-patient-meta">{dialog.record.paciente ? `Código: ${dialog.record.paciente.codigo_paciente}` : dialog.record.agenda?.nombre_reserva ? 'Reserva' : 'Sin paciente registrado'}</p></div></div>
        <dl className="activities-delete-facts"><div><dt>Fecha</dt><dd>{formatDate(dialog.record.fecha)}</dd></div><div><dt>Precio</dt><dd className="activities-price-value">{formatCurrency(dialog.record.precio)}</dd></div><div className="activities-delete-wide"><dt>Actividad</dt><dd>{dialog.record.actividad}</dd></div></dl>
      </div>
      {actionError ? <Notice className="mt-4" tone="error">{actionError}</Notice> : null}
      <div className="admin-confirm-actions"><Button data-dialog-initial disabled={busy || dialogClosing} onClick={closeDialog} variant="secondary">Cancelar</Button><Button disabled={dialogClosing} loading={busy} onClick={() => { void mutate() }} variant="danger">{busy ? 'Eliminando…' : 'Confirmar eliminación'}</Button></div>
    </div> : <ActivityForm busy={busy || dialogClosing} error={actionError} key={dialog.record?.id ?? 'new'} onCancel={closeDialog} onSave={mutate} record={dialog.record}/>}</div></AccessibleDialog> : null}
  </div>
}
