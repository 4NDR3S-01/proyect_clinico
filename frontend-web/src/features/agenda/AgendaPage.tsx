import { isAxiosError } from 'axios'
import { AlertTriangle, CalendarCheck2, CalendarClock, CalendarDays, CalendarPlus, CalendarX2, ChevronDown, ChevronLeft, ChevronRight, Clock3, Coffee, MoreVertical, Pencil, Stethoscope, Trash2, UserRound } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent, type MouseEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { appointmentLinkState } from './appointmentLink'
import { ErrorState } from '../../components/states/ErrorState'
import { LoadingState } from '../../components/states/LoadingState'
import { AccessibleDialog } from '../../components/ui/AccessibleDialog'
import { buttonClassName } from '../../components/ui/buttonStyles'
import { formatDate } from '../../utils/displayFormat'
import { useAuth } from '../auth/authContext'
import { canAgenda } from '../auth/roleAccess'
import { createMedicalAppointment, createPersonalEntry, deleteAgendaEntry, getAgendaMonth, updateAgendaEntry, type AgendaEntry, type MedicalAppointmentPayload, type PersonalEntryPayload } from './agendaService'
import { markClinicalQueriesStale, useClinicalQuery } from '../../services/clinicalQuery'
import { takeClinicalViewState, useClinicalViewState } from '../../services/clinicalViewState'
import type { AgendaPatient as Patient } from './agendaService'
import { AgendaPatientSearch } from './AgendaPatientSearch'
import { AppointmentSummary } from './AppointmentSummary'
import { appointmentStatusLabel, appointmentStatusTone } from './appointmentStatus'
import { durationMinutes, entryTone, formatDuration, summarizeEntries, timeRange, weekdayOf } from './agendaDisplay'
import { BusySlots, ClinicHoursHint, ScheduleHint } from './AgendaScheduleHints'
import { agendaUpdatePayload, slotChanged } from './agendaPayload'
import { isWeekend, medicalSlotIssue } from './clinicHours'
import { useDaySchedule } from './useDaySchedule'
import { ServiceSelect } from './ServiceSelect'
import { addMinutes } from './agendaDisplay'
import { addDays, periodDays, periodLabel, type AgendaView } from './agendaPeriod'
import { AgendaEntryDetail, AgendaTimeGrid } from './AgendaTimeGrid'
import { useAgendaRange, useNowMinutes } from './useAgendaRange'
import './agenda.css'

type AgendaState = { kind: 'loading' } | { kind: 'ready'; entries: AgendaEntry[] } | { kind: 'error'; message: string }
const two = (value: number) => String(value).padStart(2, '0')
const dateKey = (year: number, month: number, day: number) => `${year}-${two(month)}-${two(day)}`
const typeLabel = (entry: AgendaEntry) => entry.tipo === 'personal' ? 'Actividad personal' : 'Cita médica'

function errorMessage(error: unknown): string {
  if (isAxiosError(error) && !error.response) return 'No fue posible confirmar si el registro se guardó. Consulta la agenda antes de intentarlo de nuevo.'
  if (isAxiosError(error) && [409, 422].includes(error.response?.status ?? 0)) {
    const message = (error.response?.data as { message?: unknown } | undefined)?.message
    if (typeof message === 'string' && message.trim()) return message
  }
  return 'No fue posible completar la operación. Inténtalo de nuevo.'
}

type EntryChoice = { kind: 'medical'; values: MedicalAppointmentPayload } | { kind: 'personal'; values: PersonalEntryPayload }

function AgendaEntryDialog({ entry, kind, busy, error, onCancel, onSave }: { entry: AgendaEntry; kind: 'edit' | 'delete'; busy: boolean; error: string | null; onCancel: () => void; onSave: (values?: { fecha: string; hora_inicio: string; hora_fin: string; descripcion: string | null }) => void }) {
  const [fecha, setFecha] = useState(entry.fecha?.slice(0, 10) ?? '')
  const [inicio, setInicio] = useState(entry.hora_inicio?.slice(0, 5) ?? '')
  const [fin, setFin] = useState(entry.hora_fin?.slice(0, 5) ?? '')
  const [descripcion, setDescripcion] = useState(entry.descripcion ?? '')
  const [validation, setValidation] = useState<string | null>(null)
  const schedule = useDaySchedule(kind === 'edit' ? fecha : '', entry.id)
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    if (kind === 'delete') { onSave(); return }
    if (!fecha || !inicio || !fin || fin <= inicio) { setValidation('Revisa la fecha y el horario. La hora final debe ser posterior a la inicial.'); return }
    // Etapa 7.1 · el horario de atención solo se exige a citas médicas cuyo horario cambia (igual que el backend).
    const issue = entry.tipo === 'cita_medica' && slotChanged(entry, { fecha, hora_inicio: inicio, hora_fin: fin }) ? medicalSlotIssue(fecha, inicio, fin) : null
    if (issue) { setValidation(issue); return }
    onSave({ fecha, hora_inicio: inicio, hora_fin: fin, descripcion: descripcion.trim() || null })
  }
  const Icon = entry.tipo === 'personal' ? Coffee : Stethoscope
  return <form aria-label={kind === 'edit' ? 'Editar registro de agenda' : 'Eliminar registro de agenda'} className="agenda-tones" noValidate onSubmit={submit}>
    {entry.nombre_reserva ? <p className="admin-muted mb-3 text-sm">{entry.nombre_reserva} · Reserva sin registro</p> : null}
    <div className="agenda-context mb-5" data-agenda-tone={entryTone(entry)}><span className="agenda-context-icon"><Icon aria-hidden="true" size={18}/></span><div className="min-w-0"><p className="agenda-context-label">{typeLabel(entry)} · horario actual</p><p className="text-sm font-semibold text-ink-950">{entry.fecha ? <><span className="capitalize">{weekdayOf(entry.fecha)}</span>, {formatDate(entry.fecha)}</> : 'Sin fecha'} · {timeRange(entry)}</p></div></div>
    {kind === 'delete' ? <div className="agenda-confirm"><AlertTriangle aria-hidden="true" className="shrink-0" size={20}/><p className="text-sm">¿Eliminar este registro de agenda? Esta acción no se puede deshacer.</p></div> : <div className="grid gap-4 sm:grid-cols-2">
      <p className="admin-muted text-sm sm:col-span-2">Cambia la fecha o el horario para reprogramar el registro.</p>
      <label className="text-sm font-medium text-ink-950 sm:col-span-2">Fecha<input className="admin-input mt-1 w-full text-sm" data-dialog-initial onChange={(event) => setFecha(event.target.value)} required type="date" value={fecha}/></label>
      <div className="sm:col-span-2"><BusySlots schedule={schedule}/></div>
      <label className="text-sm font-medium text-ink-950">Hora de inicio<input className="admin-input mt-1 w-full text-sm" onChange={(event) => setInicio(event.target.value)} required type="time" value={inicio}/></label>
      <label className="text-sm font-medium text-ink-950">Hora de fin<input className="admin-input mt-1 w-full text-sm" onChange={(event) => setFin(event.target.value)} required type="time" value={fin}/></label>
      <ScheduleHint end={fin} schedule={schedule} start={inicio}/>
      {entry.tipo === 'cita_medica' ? <ClinicHoursHint/> : null}
      <label className="text-sm font-medium text-ink-950 sm:col-span-2">Descripción<textarea className="admin-input mt-1 w-full text-sm" onChange={(event) => setDescripcion(event.target.value)} rows={3} value={descripcion}/></label>
    </div>}
    {validation || error ? <p className="admin-notice admin-notice-error mt-4" role="alert">{validation ?? error}</p> : null}
    <div className="agenda-form-actions mt-6"><button className={buttonClassName({ variant: kind === 'delete' ? 'danger' : 'primary', className: 'min-h-11 px-5' })} disabled={busy} type="submit">{kind === 'delete' ? <Trash2 aria-hidden="true" size={16}/> : null}{busy ? 'Procesando…' : kind === 'delete' ? 'Eliminar' : 'Guardar cambios'}</button><button className={buttonClassName({ variant: 'secondary', className: 'min-h-11 px-5' })} disabled={busy} onClick={onCancel} type="button">Cancelar</button></div>
  </form>
}

function AgendaForm({ date, busy, error, onCancel, onSave, onKindChange, initialPatient = null, allowPersonal = true }: { date: string; busy: boolean; error: string | null; onCancel: () => void; onSave: (choice: EntryChoice) => void; allowPersonal?: boolean; onKindChange: (kind: 'medical' | 'personal') => void; initialPatient?: Patient | null }) {
  const [kind, setKind] = useState<'medical' | 'personal'>('medical')
  const [patient, setPatient] = useState<Patient | null>(initialPatient)
  const [reservationMode, setReservationMode] = useState(false)
  const [reservationName, setReservationName] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [description, setDescription] = useState('')
  const [serviceId, setServiceId] = useState('')
  const [serviceMinutes, setServiceMinutes] = useState<number | null>(null)
  const [validation, setValidation] = useState<string | null>(null)
  const schedule = useDaySchedule(date)
  // Con un servicio elegido, la hora de fin se calcula sola a partir de su duración (sigue siendo editable).
  const changeStart = (value: string) => { setStart(value); if (serviceMinutes && value) setEnd(addMinutes(value, serviceMinutes) ?? end) }
  const selectKind = (next: 'medical' | 'personal') => {
    if (next === kind) return
    setPatient(null)
    setServiceId('')
    setServiceMinutes(null)
    setKind(next)
    setValidation(null)
    onKindChange(next)
  }
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    if (!start || !end || end <= start) { setValidation('Ingresa un horario válido. La hora final debe ser posterior a la inicial.'); return }
    if (kind === 'medical' && !reservationMode && !patient) { setValidation('Selecciona un paciente de los resultados de búsqueda.'); return }
    if (kind === 'medical' && reservationMode && (!reservationName.trim() || reservationName.trim().length > 255)) { setValidation('Indica el nombre de la reserva (máximo 255 caracteres).'); return }
    if (kind === 'personal' && !description.trim()) { setValidation('La descripción es obligatoria para una actividad personal.'); return }
    // Etapa 7.1 · regla HorarioDeAtencion del backend: solo para citas médicas (no para actividades personales).
    const issue = kind === 'medical' ? medicalSlotIssue(date, start, end) : null
    if (issue) { setValidation(issue); return }
    setValidation(null)
    if (kind === 'personal') onSave({ kind, values: { fecha: date, hora_inicio: start, hora_fin: end, descripcion: description.trim() } })
    else onSave({ kind, values: { ...(reservationMode ? { nombre_reserva: reservationName.trim() } : patient?.codigo_paciente ? { codigo_paciente: patient.codigo_paciente } : { nombre_reserva: patient!.nombre_reserva! }), fecha: date, hora_inicio: start, hora_fin: end, descripcion: description.trim() || null, ...(serviceId ? { servicio_id: serviceId } : {}) } })
  }
  return <form aria-label={kind === 'medical' ? 'Agendar cita médica' : 'Agendar actividad personal'} className="agenda-tones" noValidate onSubmit={submit}>
    {allowPersonal ? <div aria-label="Tipo de registro" className="agenda-segmented mb-4" role="group"><button aria-pressed={kind === 'medical'} disabled={busy} onClick={() => selectKind('medical')} type="button"><Stethoscope aria-hidden="true" size={16}/>Cita médica</button><button aria-pressed={kind === 'personal'} disabled={busy} onClick={() => selectKind('personal')} type="button"><Coffee aria-hidden="true" size={16}/>Actividad personal</button></div> : null}
    <div className="agenda-context agenda-context-stack mb-4"><div className="flex min-w-0 items-center gap-3"><span className="agenda-context-icon"><CalendarDays aria-hidden="true" size={18}/></span><div className="min-w-0"><p className="agenda-context-label">Fecha seleccionada</p><p className="admin-body text-sm"><span className="capitalize">{weekdayOf(date)}</span>, <strong className="text-ink-950">{formatDate(date)}</strong></p></div></div><BusySlots schedule={schedule}/></div>
    <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:gap-x-4">
      {kind === 'medical' ? <><fieldset className="agenda-fieldset col-span-2"><legend className="agenda-legend">Paciente</legend><div aria-label="Origen del paciente" className="agenda-segmented agenda-segmented-sm mb-3" role="group"><button aria-pressed={!reservationMode} disabled={busy} onClick={() => { setReservationMode(false); setReservationName(''); setValidation(null) }} type="button"><UserRound aria-hidden="true" size={15}/>Paciente o reserva existente</button><button aria-pressed={reservationMode} disabled={busy} onClick={() => { setReservationMode(true); setPatient(null); setValidation(null) }} type="button"><CalendarPlus aria-hidden="true" size={15}/>Nueva reserva sin registro</button></div>{reservationMode ? <label className="block text-sm font-medium text-ink-950">Nombre de la reserva<input className="admin-input mt-1 w-full text-sm" disabled={busy} maxLength={255} onChange={(event) => setReservationName(event.target.value)} required value={reservationName}/></label> : <AgendaPatientSearch disabled={busy} onSelect={(next) => { setPatient(next); setValidation(null) }} selected={patient}/>}</fieldset><ServiceSelect className="col-span-2" disabled={busy} onChange={(id, service) => { setServiceId(id); const minutes = service?.duracion_minutos ?? null; setServiceMinutes(minutes); if (minutes && start) setEnd(addMinutes(start, minutes) ?? end); if (service && !description.trim()) setDescription(service.nombre) }} value={serviceId}/></> : null}
      <label className="text-sm font-medium text-ink-950">Hora de inicio<input className="admin-input mt-1 w-full text-sm" onChange={(event) => changeStart(event.target.value)} required type="time" value={start}/></label>
      <label className="text-sm font-medium text-ink-950">Hora de fin<input className="admin-input mt-1 w-full text-sm" onChange={(event) => setEnd(event.target.value)} required type="time" value={end}/></label>
      <ScheduleHint end={end} schedule={schedule} start={start}/>
      {kind === 'medical' ? <ClinicHoursHint/> : null}
      <label className="text-sm font-medium text-ink-950 col-span-2">{kind === 'medical' ? 'Descripción (opcional)' : 'Descripción'}<textarea className="admin-input mt-1 w-full text-sm" onChange={(event) => setDescription(event.target.value)} placeholder={kind === 'medical' ? 'Motivo de la consulta' : 'Ej. reunión, capacitación'} required={kind === 'personal'} rows={2} value={description}/></label>
    </div>
    {validation || error ? <p className="admin-notice admin-notice-error mt-4" role="alert">{validation ?? error}</p> : null}
    <div className="agenda-form-actions sticky bottom-0 z-30 mt-5 border-t border-[color:var(--ds-border)] bg-white pt-4"><button className={buttonClassName({ className: 'min-h-11 px-5' })} disabled={busy} type="submit">{busy ? 'Guardando…' : kind === 'medical' ? 'Guardar cita' : 'Guardar actividad'}</button><button className={buttonClassName({ variant: 'secondary', className: 'min-h-11 px-5' })} disabled={busy} onClick={onCancel} type="button">Cancelar</button></div>
  </form>
}

export function AgendaPage() {
  const academicEnabled = import.meta.env.VITE_ENABLE_ACADEMIC_ORCHESTRATION === 'true'
  const location = useLocation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const now = new Date()
  const [month, setMonth] = useClinicalViewState('agenda.month', () => ({ year: now.getFullYear(), value: now.getMonth() + 1 }))
  const [selectedDate, setSelectedDate] = useClinicalViewState('agenda.date', () => dateKey(now.getFullYear(), now.getMonth() + 1, now.getDate()))
  const [daySelected, setDaySelected] = useClinicalViewState('agenda.daySelected', () => false)
  const [appointmentOpen, setAppointmentOpen] = useState(false)
  const [appointmentKind, setAppointmentKind] = useState<'medical' | 'personal'>('medical')
  const [appointmentBusy, setAppointmentBusy] = useState(false)
  const [appointmentError, setAppointmentError] = useState<string | null>(null)
  const [appointmentSuccess, setAppointmentSuccess] = useState<string | null>(null)
  const [prefillPatient, setPrefillPatient] = useState<Patient | null>(null)
  const [entryDialog, setEntryDialog] = useState<{ kind: 'edit' | 'delete'; entry: AgendaEntry } | null>(null)
  const [entryBusy, setEntryBusy] = useState(false)
  const [entryError, setEntryError] = useState<string | null>(null)
  const [summaryId, setSummaryId] = useState<string | null>(null)
  const [view, setView] = useClinicalViewState<AgendaView>('agenda.view', () => 'month')
  const [detail, setDetail] = useState<AgendaEntry | null>(null)
  const detailTrigger = useRef<HTMLButtonElement | null>(null)
  const clock = useNowMinutes()
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const [menuAbove, setMenuAbove] = useState(false)
  const [pickerStep, setPickerStep] = useState<'years' | 'months' | 'days'>('days')
  const [pickerYear, setPickerYear] = useState(month.year)
  const [yearPage, setYearPage] = useState(Math.floor(month.year / 12) * 12)
  const [panelHeight, setPanelHeight] = useState<number | null>(null)
  const sideColumn = useRef<HTMLDivElement | null>(null)
  const recordsCard = useRef<HTMLElement | null>(null)
  const recordsList = useRef<HTMLDivElement | null>(null)
  const recordsContent = useRef<HTMLDivElement | null>(null)
  const appointmentPending = useRef(false)
  const appointmentTrigger = useRef<HTMLButtonElement | null>(null)
  const summaryTrigger = useRef<HTMLButtonElement | null>(null)
  // Etapa 7.1 · permisos por operación (roleAccess): la asistente programa, edita y cancela citas médicas;
  // los eventos personales y la eliminación siguen siendo de la doctora.
  const canSchedule = canAgenda(user?.role, 'crearCita')
  const canPersonal = canAgenda(user?.role, 'eventoPersonal')
  const canDelete = canAgenda(user?.role, 'eliminar')
  const canAttend = canAgenda(user?.role, 'completarCita')
  const canEditEntry = (entry: AgendaEntry) => canAgenda(user?.role, entry.tipo === 'personal' ? 'editarEventoPersonal' : 'editarCita')
  useEffect(() => {
    if (location.state?.dashboardAction !== 'programar-cita' || !canSchedule) return
    const timer = window.setTimeout(() => {
      const today = new Date()
      setMonth({ year: today.getFullYear(), value: today.getMonth() + 1 })
      setSelectedDate(dateKey(today.getFullYear(), today.getMonth() + 1, today.getDate()))
      setDaySelected(true)
      setAppointmentKind('medical')
      setAppointmentError(null)
      // Desde el expediente: el paciente llega solo en memoria y se usa una vez.
      setPrefillPatient(takeClinicalViewState<Patient>('agenda.prefillPatient') ?? null)
      setAppointmentOpen(true)
      navigate(location.pathname, { replace: true, state: null })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [canSchedule, location.pathname, location.state, navigate, setDaySelected, setMonth, setSelectedDate])
  const query = useClinicalQuery(['agenda', month.value, month.year], (signal) => getAgendaMonth(month.value, month.year, signal))
  const state: AgendaState = query.data ? { kind: 'ready', entries: query.data }
    : query.isError ? { kind: 'error', message: 'No fue posible cargar la agenda. Inténtalo de nuevo.' } : { kind: 'loading' }
  const recordsRevision = `${month.year}-${month.value}-${query.dataUpdatedAt}`
  useEffect(() => {
    if (state.kind !== 'ready' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const element = recordsContent.current
    if (!element || typeof element.animate !== 'function') return
    const animation = element.animate([{ opacity: .25 }, { opacity: 1 }], { duration: 250, easing: 'ease-out' })
    return () => animation.cancel()
  }, [recordsRevision, state.kind])
  useLayoutEffect(() => {
    const measure = () => {
      if (!sideColumn.current || !recordsCard.current) return
      const main = recordsCard.current.closest('main')
      const bottomPadding = main ? parseFloat(window.getComputedStyle(main).paddingBottom) || 0 : 0
      const top = recordsCard.current.getBoundingClientRect().top
      setPanelHeight(Math.floor(Math.max(sideColumn.current.getBoundingClientRect().height, window.innerHeight - top - bottomPadding)))
    }
    measure()
    const observer = new ResizeObserver(measure)
    if (sideColumn.current) observer.observe(sideColumn.current)
    window.addEventListener('resize', measure)
    return () => { observer.disconnect(); window.removeEventListener('resize', measure) }
  }, [pickerStep, appointmentSuccess, state.kind, query.isFetching, query.isError])
  useEffect(() => {
    if (!openMenuId) return
    const close = (event: globalThis.MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !(event.target as HTMLElement | null)?.closest('[data-entry-menu]')) setOpenMenuId(null)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close) }
  }, [openMenuId])
  const load = async (): Promise<boolean> => {
    await markClinicalQueriesStale(['agenda'])
    // En semana o día se refrescan también los meses visibles (una semana puede abarcar dos meses).
    const [main, visible] = await Promise.all([query.refetch(), timeView ? range.retry() : Promise.resolve(true)])
    return main.isSuccess && visible
  }

  const selectMonth = (year: number, value: number) => {
    setMonth({ year, value })
    setSelectedDate(dateKey(year, value, 1))
    setDaySelected(false)
    setAppointmentSuccess(null)
    setPickerStep('days')
  }
  const shiftMonth = (change: number) => {
    const next = new Date(month.year, month.value - 1 + change, 1)
    selectMonth(next.getFullYear(), next.getMonth() + 1)
  }
  const dayCount = new Date(month.year, month.value, 0).getDate()
  const offset = (new Date(month.year, month.value - 1, 1).getDay() + 6) % 7
  const days = Array.from({ length: dayCount }, (_, index) => index + 1)
  const todayKey = dateKey(now.getFullYear(), now.getMonth() + 1, now.getDate())
  const monthLabel = new Intl.DateTimeFormat('es-EC', { month: 'long', year: 'numeric' }).format(new Date(month.year, month.value - 1, 1))
  // Texto visible del selector; el nombre accesible lo incluye (WCAG 2.5.3, etiqueta en el nombre).
  const pickerTitle = pickerStep === 'years' ? 'Seleccionar año' : pickerStep === 'months' ? `Meses de ${pickerYear}` : monthLabel
  const monthEntries = state.kind === 'ready'
    ? state.entries.filter((entry) => entry.fecha?.slice(0, 7) === `${month.year}-${two(month.value)}`)
      .sort((a, b) => `${a.fecha} ${a.hora_inicio ?? ''}`.localeCompare(`${b.fecha} ${b.hora_inicio ?? ''}`))
    : []
  const groupedEntries = monthEntries.reduce<{ date: string; entries: AgendaEntry[] }[]>((groups, entry) => {
    const date = entry.fecha!.slice(0, 10)
    const last = groups.at(-1)
    if (last?.date === date) last.entries.push(entry)
    else groups.push({ date, entries: [entry] })
    return groups
  }, [])
  const summary = summarizeEntries(monthEntries)
  const todayEntries = monthEntries.filter((entry) => entry.fecha?.slice(0, 10) === todayKey)
  const currentTime = `${two(now.getHours())}:${two(now.getMinutes())}`
  const nextToday = todayEntries.find((entry) => entry.tipo === 'cita_medica' && entry.estado === 'programada' && (entry.hora_inicio?.slice(0, 5) ?? '') >= currentTime)
  const viewingCurrentMonth = month.year === now.getFullYear() && month.value === now.getMonth() + 1
  const monthChip = new Intl.DateTimeFormat('es-EC', { month: 'short', year: 'numeric' }).format(new Date(month.year, month.value - 1, 1))
  // Vistas por franjas: el día seleccionado es el ancla; sin selección, hoy (mes actual) o el día 1 del mes visto.
  const anchor = daySelected ? selectedDate : viewingCurrentMonth ? todayKey : selectedDate
  const timeView = view === 'month' ? null : view
  const visibleDays = timeView ? periodDays(timeView, anchor) : []
  const range = useAgendaRange(visibleDays.length ? visibleDays : [anchor], timeView !== null)
  const goToDate = (key: string) => {
    setMonth({ year: Number(key.slice(0, 4)), value: Number(key.slice(5, 7)) })
    setSelectedDate(key)
    setDaySelected(true)
    setPickerStep('days')
    setAppointmentSuccess(null)
  }
  const changeView = (next: AgendaView) => {
    if (next === view) return
    if (next !== 'month') goToDate(anchor)
    setView(next)
  }
  const shiftPeriod = (direction: number) => goToDate(addDays(anchor, direction * (view === 'week' ? 7 : 1)))
  const openDetail = (entry: AgendaEntry, trigger: HTMLButtonElement) => { detailTrigger.current = trigger; setDetail(entry) }
  const closeDetail = () => { setDetail(null); detailTrigger.current?.focus() }
  const openDatePicker = () => { setPickerYear(month.year); setYearPage(Math.floor(month.year / 12) * 12); setPickerStep('years') }
  const goToToday = () => {
    const today = new Date()
    setMonth({ year: today.getFullYear(), value: today.getMonth() + 1 })
    setSelectedDate(dateKey(today.getFullYear(), today.getMonth() + 1, today.getDate()))
    setDaySelected(true)
    setPickerStep('days')
    setAppointmentSuccess(null)
  }
  const openAppointment = (date: string, trigger: HTMLButtonElement) => {
    setSelectedDate(date); setDaySelected(true); setAppointmentSuccess(null)
    appointmentTrigger.current = trigger; setAppointmentError(null); setAppointmentKind('medical'); setPrefillPatient(null); setAppointmentOpen(true)
  }
  const openScheduler = (event: MouseEvent<HTMLButtonElement>) => {
    const target = daySelected && selectedDate.startsWith(`${month.year}-${two(month.value)}`) ? selectedDate : viewingCurrentMonth ? todayKey : dateKey(month.year, month.value, 1)
    setPickerStep('days')
    openAppointment(target, event.currentTarget)
  }
  const closeAppointment = () => { if (appointmentPending.current) return; setAppointmentOpen(false); setAppointmentError(null); appointmentTrigger.current?.focus() }
  const saveAppointment = async (choice: EntryChoice) => {
    if (appointmentPending.current) return
    appointmentPending.current = true; setAppointmentBusy(true); setAppointmentError(null)
    try {
      if (choice.kind === 'medical') {
        await createMedicalAppointment(choice.values)
        void markClinicalQueriesStale(['dashboard-report'])
        void markClinicalQueriesStale(['reports'])
      } else await createPersonalEntry(choice.values)
      const refreshed = await load()
      setAppointmentOpen(false)
      const label = choice.kind === 'medical' ? 'La cita' : 'La actividad personal'
      setAppointmentSuccess(refreshed ? choice.kind === 'medical' ? 'Cita médica registrada correctamente.' : 'Actividad personal registrada correctamente.' : `${label} se registró, pero no fue posible actualizar el calendario. Reintenta la consulta antes de agendar otra.`)
      appointmentTrigger.current?.focus()
    } catch (error) { setAppointmentError(errorMessage(error)) }
    finally { appointmentPending.current = false; setAppointmentBusy(false) }
  }
  const saveEntryAction = async (values?: { fecha: string; hora_inicio: string; hora_fin: string; descripcion: string | null }) => {
    if (!entryDialog || entryBusy) return
    setEntryBusy(true); setEntryError(null)
    try {
      const message = entryDialog.kind === 'edit'
        ? await updateAgendaEntry(entryDialog.entry.id, agendaUpdatePayload(entryDialog.entry, values!))
        : await deleteAgendaEntry(entryDialog.entry.id)
      if (entryDialog.entry.tipo === 'cita_medica') {
        void markClinicalQueriesStale(['dashboard-report'])
        void markClinicalQueriesStale(['reports'])
        void markClinicalQueriesStale(['cash'])
        void markClinicalQueriesStale(['activities'])
        void markClinicalQueriesStale(['activities-total'])
      }
      const refreshed = await load()
      setAppointmentSuccess(refreshed ? message : `${message} No fue posible actualizar el calendario; vuelve a cargarlo.`)
      setEntryDialog(null)
    } catch (error) { setEntryError(errorMessage(error)) }
    finally { setEntryBusy(false) }
  }
  const stats = [
    { key: 'scheduled', label: 'Programadas', value: summary.scheduled, Icon: CalendarClock },
    { key: 'completed', label: 'Completadas', value: summary.completed, Icon: CalendarCheck2 },
    { key: 'cancelled', label: 'Canceladas', value: summary.cancelled, Icon: CalendarX2 },
    { key: 'personal', label: 'Actividades personales', value: summary.personal, Icon: Coffee },
  ] as const

  return <div className="agenda-page agenda-tones admin-reveal space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3"><div className="min-w-0"><p className="admin-kicker">Organización clínica</p><h1 className="admin-page-title mt-1">Agenda</h1><p className="admin-body mt-1">Consulta las citas y actividades del mes{canSchedule ? ' y selecciona un día para agendar.' : '.'}</p></div>{canSchedule ? <button className={buttonClassName({ className: 'min-h-11 px-5' })} onClick={openScheduler} type="button"><CalendarPlus aria-hidden="true" size={17}/>Programar cita</button> : null}</header>
    <div className="agenda-toolbar">
      <div aria-label="Vista de la agenda" className="agenda-segmented" role="group">{([['day', 'Día'], ['week', 'Semana'], ['month', 'Mes']] as const).map(([value, label]) => <button aria-pressed={view === value} key={value} onClick={() => changeView(value)} type="button">{label}</button>)}</div>
      {timeView ? <div className="agenda-period-nav"><button aria-label={timeView === 'week' ? 'Semana anterior' : 'Día anterior'} className="admin-secondary grid size-10 place-items-center rounded-xl" onClick={() => shiftPeriod(-1)} type="button"><ChevronLeft aria-hidden="true" size={19}/></button><button className={buttonClassName({ variant: 'secondary', className: 'min-h-10 px-4' })} onClick={() => goToDate(todayKey)} type="button">{timeView === 'week' ? 'Esta semana' : 'Hoy'}</button><button aria-label={timeView === 'week' ? 'Semana siguiente' : 'Día siguiente'} className="admin-secondary grid size-10 place-items-center rounded-xl" onClick={() => shiftPeriod(1)} type="button"><ChevronRight aria-hidden="true" size={19}/></button><p aria-live="polite" className="agenda-period-label">{periodLabel(visibleDays)}</p></div> : null}
    </div>
    {state.kind === 'ready' && query.isFetching ? <p className="agenda-sync admin-muted text-sm" role="status"><span aria-hidden="true" className="admin-spinner"/>Actualizando agenda…</p> : null}
    {state.kind === 'ready' && query.isError ? <p className="admin-notice admin-notice-error" role="alert">No fue posible actualizar la agenda. <button className="dashboard-retry" onClick={() => { void load() }} type="button">Reintentar</button></p> : null}
    {appointmentSuccess ? <p className="admin-success agenda-success rounded-xl p-4 text-sm" role="status"><CalendarCheck2 aria-hidden="true" className="shrink-0" size={18}/>{appointmentSuccess}</p> : null}
    {appointmentOpen ? <AccessibleDialog busy={appointmentBusy} description="Los cruces de horario se validan al guardar." onClose={closeAppointment} title={appointmentKind === 'medical' ? 'Agendar cita médica' : 'Agendar actividad personal'} titleId="agenda-appointment-title"><AgendaForm allowPersonal={canPersonal} busy={appointmentBusy} date={selectedDate} initialPatient={prefillPatient} error={appointmentError} onCancel={closeAppointment} onKindChange={(next) => { setAppointmentKind(next); setAppointmentError(null) }} onSave={(choice) => { void saveAppointment(choice) }}/></AccessibleDialog> : null}
    {entryDialog ? <AccessibleDialog busy={entryBusy} compact={entryDialog.kind === 'delete'} onClose={() => { if (!entryBusy) { setEntryDialog(null); setEntryError(null) } }} title={entryDialog.kind === 'edit' ? 'Editar registro de agenda' : 'Eliminar registro'} titleId="agenda-entry-dialog-title"><AgendaEntryDialog busy={entryBusy} entry={entryDialog.entry} error={entryError} kind={entryDialog.kind} onCancel={() => { setEntryDialog(null); setEntryError(null) }} onSave={(values) => { void saveEntryAction(values) }}/></AccessibleDialog> : null}
    {detail ? <AccessibleDialog onClose={closeDetail} title="Detalle del registro" titleId="agenda-detail-title"><AgendaEntryDetail canAttend={canAttend} canDelete={canDelete} canEdit={canEditEntry(detail)} entry={detail} onDelete={() => { setDetail(null); setEntryError(null); setEntryDialog({ kind: 'delete', entry: detail }) }} onEdit={() => { setDetail(null); setEntryError(null); setEntryDialog({ kind: 'edit', entry: detail }) }}/></AccessibleDialog> : null}
    {summaryId ? <AccessibleDialog onClose={() => { setSummaryId(null); summaryTrigger.current?.focus() }} title="Resumen de cita" titleId="agenda-summary-title"><AppointmentSummary id={summaryId}/></AccessibleDialog> : null}
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
      <div className="grid min-w-0 items-start gap-5 md:grid-cols-[minmax(0,400px)_minmax(0,1fr)] xl:sticky xl:top-6 xl:grid-cols-1" ref={sideColumn}>
      <section aria-label={`Calendario de ${monthLabel}`} className="agenda-card admin-surface w-full min-w-0 p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-3"><button aria-label="Abrir selector de año, mes y día" className="agenda-icon-button shrink-0" onClick={openDatePicker} type="button"><CalendarDays aria-hidden="true" size={21}/></button><div className="min-w-0"><h2 className="text-lg font-bold capitalize text-ink-950"><button aria-label={`${pickerTitle}: seleccionar año y mes`} className="inline-flex items-center gap-1 rounded-lg text-left hover:text-clinic-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-clinic-600" onClick={openDatePicker} type="button">{pickerTitle}<ChevronDown aria-hidden="true" className="shrink-0 text-clinic-600" size={16}/></button></h2><p className="text-xs font-medium text-[color:var(--ds-text-meta)]">Año → Mes → Días</p></div></div>
          <div className="flex shrink-0 items-center gap-1.5"><button aria-label="Mes anterior" className="admin-secondary grid size-10 place-items-center rounded-xl" onClick={() => shiftMonth(-1)} type="button"><ChevronLeft aria-hidden="true" size={19}/></button><button aria-label="Mes siguiente" className="admin-secondary grid size-10 place-items-center rounded-xl" onClick={() => shiftMonth(1)} type="button"><ChevronRight aria-hidden="true" size={19}/></button></div>
        </div>
        {pickerStep === 'years' ? <div aria-label="Seleccionar año" className="agenda-view-enter space-y-4">
          <div className="flex items-center justify-between text-sm font-semibold text-[color:var(--ds-text-secondary)]"><button aria-label="Años anteriores" className="admin-secondary grid size-9 place-items-center rounded-lg" onClick={() => setYearPage((year) => year - 12)} type="button"><ChevronLeft aria-hidden="true" size={17}/></button><span>{yearPage}–{yearPage + 11}</span><button aria-label="Años siguientes" className="admin-secondary grid size-9 place-items-center rounded-lg" onClick={() => setYearPage((year) => year + 12)} type="button"><ChevronRight aria-hidden="true" size={17}/></button></div>
          <div className="grid grid-cols-4 gap-x-1 gap-y-3 py-1">{Array.from({ length: 12 }, (_, index) => yearPage + index).map((year) => <button aria-pressed={year === pickerYear} className="agenda-picker-choice grid min-h-16 place-items-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-clinic-600" key={year} onClick={() => { setPickerYear(year); setPickerStep('months') }} type="button"><span className={`grid size-16 place-items-center rounded-full text-sm font-semibold transition-colors ${year === pickerYear ? 'bg-clinic-600 text-white' : year === now.getFullYear() ? 'text-clinic-700 ring-1 ring-clinic-200 hover:bg-clinic-50' : 'text-ink-950 hover:bg-clinic-50'}`}>{year}</span></button>)}</div>
          <button className="text-sm font-semibold text-clinic-700 hover:underline" onClick={() => setPickerStep('days')} type="button">Volver al calendario</button>
        </div> : pickerStep === 'months' ? <div aria-label="Seleccionar mes" className="agenda-view-enter space-y-4" key={`months-${pickerYear}`}>
          <div className="grid grid-cols-4 gap-x-1 gap-y-3 py-1">{Array.from({ length: 12 }, (_, index) => index + 1).map((value) => {
            const date = new Date(pickerYear, value - 1, 1)
            const label = new Intl.DateTimeFormat('es-EC', { month: 'long' }).format(date)
            const shortLabel = new Intl.DateTimeFormat('es-EC', { month: 'short' }).format(date).replace('.', '')
            const active = pickerYear === month.year && value === month.value
            return <button aria-label={label} aria-pressed={active} className="agenda-picker-choice grid min-h-16 place-items-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-clinic-600" key={value} onClick={() => selectMonth(pickerYear, value)} type="button"><span className={`grid size-16 place-items-center rounded-full text-sm font-semibold capitalize transition-colors ${active ? 'bg-clinic-600 text-white' : 'text-ink-950 hover:bg-clinic-50'}`}>{shortLabel}</span></button>
          })}</div>
          <button className="text-sm font-semibold text-clinic-700 hover:underline" onClick={() => setPickerStep('years')} type="button">Volver a años</button>
        </div> : <div className="agenda-view-enter agenda-month grid grid-cols-7 gap-1.5 text-center text-xs font-bold" key={`days-${month.year}-${month.value}`}>
          {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((label, index) => <span className={`pb-1 ${index > 4 ? 'agenda-weekend' : ''}`} key={index}>{label}</span>)}
          {Array.from({ length: offset }, (_, index) => <span aria-hidden="true" key={`empty-${index}`}/>)}
          {days.map((day) => {
            const key = dateKey(month.year, month.value, day)
            const records = state.kind === 'ready' ? state.entries.filter((entry) => entry.fecha?.slice(0, 10) === key) : []
            const active = daySelected && selectedDate === key
            const today = key === todayKey
            return <button aria-label={`Seleccionar ${day} de ${monthLabel}${records.length ? `, ${records.length} ${records.length === 1 ? 'registro' : 'registros'}` : ''}${isWeekend(key) ? ', sin atención' : ''}`} aria-current={today ? 'date' : undefined} aria-pressed={active} className={`agenda-day relative min-h-[46px] rounded-xl border p-1 text-center${active ? ' is-active' : today ? ' is-today' : ''}${records.length ? ' has-records' : ''}${isWeekend(key) ? ' is-closed' : ''}`} key={key} onClick={(event) => { if (timeView) { goToDate(key); return } setSelectedDate(key); setDaySelected(true); setAppointmentSuccess(null); if (canSchedule) openAppointment(key, event.currentTarget) }} type="button"><span className="agenda-day-number">{day}</span>{records.length ? <span aria-hidden="true" className="agenda-day-dots">{records.slice(0, 3).map((record) => <i data-agenda-tone={entryTone(record)} key={record.id}/>)}{records.length > 3 ? <b>+</b> : null}</span> : null}</button>
          })}
        </div>}
        {pickerStep === 'days' ? <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[color:var(--ds-border)] pt-3 text-xs text-[color:var(--ds-text-secondary)]"><span className="flex flex-wrap items-center gap-x-3 gap-y-1"><span className="flex items-center gap-1.5"><span aria-hidden="true" className="agenda-legend-dot"/>Día con registros</span><span className="flex items-center gap-1.5"><span aria-hidden="true" className="agenda-legend-today"/>Hoy</span></span><button className="rounded-lg px-2 py-1 font-semibold text-clinic-700 hover:bg-clinic-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-clinic-600" onClick={goToToday} type="button">Ir a hoy</button></div> : null}
      </section>
      <section aria-labelledby="agenda-summary-heading" className="agenda-card admin-surface min-w-0 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-base font-bold text-ink-950" id="agenda-summary-heading">Resumen del mes</h2><span className="agenda-chip capitalize">{monthChip}</span></div>
        <dl className="mt-3 grid grid-cols-2 gap-2.5">{stats.map(({ key, label, value, Icon }) => <div className="agenda-stat" data-agenda-tone={key} key={key}><dt><Icon aria-hidden="true" size={15}/>{label}</dt><dd>{state.kind === 'ready' ? value : '—'}</dd></div>)}</dl>
        {viewingCurrentMonth && state.kind === 'ready' ? <p className="agenda-today-line"><Clock3 aria-hidden="true" className="shrink-0 text-clinic-600" size={16}/><span>Hoy: <strong>{todayEntries.length} {todayEntries.length === 1 ? 'registro' : 'registros'} en agenda</strong>{nextToday ? <> · próxima cita a las <strong>{nextToday.hora_inicio?.slice(0, 5)}</strong></> : todayEntries.length ? ' · sin citas pendientes por atender' : ''}</span></p> : null}
      </section>
      </div>
      {timeView ? <section aria-label={timeView === 'week' ? 'Agenda semanal' : 'Agenda diaria'} className="agenda-card admin-surface max-md:order-first flex min-w-0 flex-col gap-3 p-4 sm:p-5 xl:h-[var(--agenda-panel-height)] xl:overflow-hidden" ref={recordsCard} style={panelHeight === null ? undefined : { '--agenda-panel-height': `${panelHeight}px` } as CSSProperties}>
        <div className="flex shrink-0 flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h2 className="text-xl font-bold text-ink-950 sm:text-2xl">{timeView === 'week' ? 'Semana' : 'Día'}</h2><p className="admin-muted mt-1 text-sm first-letter:uppercase">{periodLabel(visibleDays)}{visibleDays.every((day) => range.status[day] === 'ready') ? ` · ${range.entries.length} ${range.entries.length === 1 ? 'registro' : 'registros'}` : ''}</p></div>{range.fetching ? <p className="agenda-sync admin-muted text-sm" role="status"><span aria-hidden="true" className="admin-spinner"/>Actualizando…</p> : null}</div>
        <div className="agenda-view-enter flex min-h-0 flex-1 flex-col" key={`${timeView}-${visibleDays[0]}`}><AgendaTimeGrid canSchedule={canSchedule} days={visibleDays} entries={range.entries} nowMinutes={clock.minutes} onOpenEntry={openDetail} onRetry={() => { void range.retry() }} onSchedule={(date, trigger) => openAppointment(date, trigger)} status={range.status} todayKey={todayKey} view={timeView}/></div>
      </section> : <section aria-label="Registros agendados" className="agenda-card admin-surface flex min-w-0 flex-col p-4 sm:p-5 xl:h-[var(--agenda-panel-height)] xl:overflow-hidden" ref={recordsCard} style={panelHeight === null ? undefined : { '--agenda-panel-height': `${panelHeight}px` } as CSSProperties}>
        <div className="flex shrink-0 flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-bold text-ink-950 sm:text-2xl">Registros del mes</h2>{state.kind === 'ready' ? <p className="admin-muted mt-1 text-sm">{monthEntries.length} {monthEntries.length === 1 ? 'registro agendado' : 'registros agendados'}</p> : null}</div><span className="agenda-chip agenda-chip-lg capitalize">{monthChip}</span></div>
        <div aria-label="Lista de registros del mes" className="agenda-records min-h-0 xl:mt-3 xl:flex-1 xl:overflow-y-auto xl:overscroll-contain xl:pr-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-clinic-600" ref={recordsList} role="region" tabIndex={groupedEntries.length ? 0 : -1}>
        {state.kind === 'loading' ? <LoadingState label="Cargando agenda…" rows={5}/> : state.kind === 'error' ? <div className="mt-5"><ErrorState description={state.message} onRetry={() => { void load() }}/></div> : <div ref={recordsContent}>
          {groupedEntries.length === 0 ? <div className="agenda-empty mt-5"><span className="admin-module-icon size-12 rounded-[14px]"><CalendarDays aria-hidden="true" size={22}/></span><div><p className="admin-muted text-sm">No hay registros agendados para este mes.</p>{canSchedule ? <p className="mt-1 text-sm text-[color:var(--ds-text-meta)]">Selecciona un día del calendario o usa «Programar cita».</p> : null}</div></div> : <div className="mt-4 space-y-4">{groupedEntries.map((group) => <div className="agenda-group" data-today={group.date === todayKey} key={group.date}>
            <div className="agenda-group-head"><div className="flex min-w-0 items-center gap-3"><span aria-hidden="true" className="agenda-group-day">{Number(group.date.slice(8, 10))}</span><div className="min-w-0"><p className="agenda-group-weekday">{weekdayOf(group.date)}{group.date === todayKey ? <span className="agenda-today-badge">Hoy</span> : null}</p><h3 className="text-sm font-bold text-ink-950">{formatDate(group.date)}</h3></div></div><span className="admin-muted text-sm">{group.entries.length} {group.entries.length === 1 ? 'registro' : 'registros'}</span></div>
            <ul className="agenda-entries">{group.entries.map((entry) => {
              const tone = entryTone(entry)
              const minutes = durationMinutes(entry.hora_inicio, entry.hora_fin)
              const TypeIcon = entry.tipo === 'personal' ? Coffee : Stethoscope
              return <li className="agenda-entry" data-agenda-tone={tone} key={entry.id}>
              <time className="agenda-entry-time">{entry.hora_inicio?.slice(0, 5) ?? 'Hora no disponible'}{entry.hora_fin ? <><span className="agenda-entry-sep"> – </span><span className="agenda-entry-end">{entry.hora_fin.slice(0, 5)}</span></> : null}</time>
              <div className="agenda-entry-body"><p className="agenda-entry-type"><TypeIcon aria-hidden="true" size={13}/>{typeLabel(entry)}{minutes ? <span className="agenda-entry-duration"> · {formatDuration(minutes)}</span> : null}</p><p className="mt-0.5 break-words text-sm font-semibold text-ink-950">{entry.descripcion || (entry.tipo === 'cita_medica' ? entry.paciente?.nombres ?? entry.nombre_reserva ?? 'Cita médica' : 'Actividad personal')}</p>{entry.paciente || entry.nombre_reserva ? <p className="admin-muted mt-0.5 break-words text-sm">{entry.paciente?.nombres ?? entry.nombre_reserva}{entry.paciente?.codigo_paciente ? <span className="agenda-entry-code"> · {entry.paciente.codigo_paciente}</span> : null}{!entry.paciente_id ? ' · Reserva sin registro' : ''}</p> : null}</div>
              {entry.estado || (academicEnabled && entry.tipo === 'cita_medica' && entry.paciente_id) ? <div className="agenda-entry-status">{entry.estado ? <span aria-label={`Estado: ${entry.estado}`} className={`admin-pill admin-pill-dot admin-pill-${appointmentStatusTone(entry)}`}>{appointmentStatusLabel(entry)}</span> : null}{academicEnabled && entry.tipo === 'cita_medica' && entry.paciente_id ? <button className="admin-secondary min-h-10 rounded-lg px-3 text-sm font-semibold" onClick={(event) => { summaryTrigger.current = event.currentTarget; setSummaryId(entry.id) }} type="button">Consultar resumen de cita</button> : null}</div> : null}
              {canEditEntry(entry) || canDelete || entry.tipo === 'cita_medica' ? <div className="agenda-entry-menu relative" data-entry-menu><button aria-expanded={openMenuId === entry.id} aria-label={`Más opciones para ${entry.descripcion || entry.paciente?.nombres || entry.nombre_reserva || 'registro'}`} className="admin-ghost grid size-10 place-items-center rounded-xl" onClick={(event) => { if (openMenuId === entry.id) { setOpenMenuId(null); return } const bottom = Math.min(recordsList.current?.getBoundingClientRect().bottom ?? window.innerHeight, window.innerHeight); setMenuAbove(bottom - event.currentTarget.getBoundingClientRect().bottom < 150); setOpenMenuId(entry.id) }} type="button"><MoreVertical aria-hidden="true" size={18}/></button>{openMenuId === entry.id ? <div className={`agenda-menu absolute right-0 z-10 min-w-40 rounded-xl border border-[color:var(--ds-border)] bg-white p-1 shadow-lg ${menuAbove ? 'bottom-full mb-1' : 'top-full mt-1'}`}>{entry.tipo === 'cita_medica' ? <Link className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-ink-950 hover:bg-clinic-50" state={appointmentLinkState(entry)} to="/citas-medicas"><Stethoscope aria-hidden="true" className="text-clinic-600" size={15}/>{canAttend && entry.estado === 'programada' ? 'Atender cita' : 'Ver cita'}</Link> : null}{canEditEntry(entry) ? <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-ink-950 hover:bg-clinic-50" onClick={() => { setOpenMenuId(null); setEntryError(null); setEntryDialog({ kind: 'edit', entry }) }} type="button"><Pencil aria-hidden="true" className="text-clinic-600" size={15}/>Editar</button> : null}{canDelete ? <button className="admin-danger-ghost flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium" onClick={() => { setOpenMenuId(null); setEntryError(null); setEntryDialog({ kind: 'delete', entry }) }} type="button"><Trash2 aria-hidden="true" size={15}/>Eliminar</button> : null}</div> : null}</div> : null}
            </li>})}</ul>
          </div>)}</div>}
        </div>}
        </div>
      </section>}
    </div>
  </div>
}
