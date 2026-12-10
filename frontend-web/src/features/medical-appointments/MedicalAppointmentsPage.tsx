import { isAxiosError } from 'axios'
import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { EmptyState } from '../../components/states/EmptyState'
import { ErrorState } from '../../components/states/ErrorState'
import { LoadingState } from '../../components/states/LoadingState'
import { AccessibleDialog } from '../../components/ui/AccessibleDialog'
import { buttonClassName } from '../../components/ui/buttonStyles'
import { Pagination } from '../../components/ui/Pagination'
import { formatDate } from '../../utils/displayFormat'
import { AlertTriangle, Armchair, CalendarClock, CalendarDays, CalendarX2, ChevronLeft, ChevronRight, ClipboardList, Clock3, FileText, HeartPulse, Inbox, MoreVertical, Pencil, Save, Search, SlidersHorizontal, Stethoscope, Trash2, Undo2, UserX, X } from 'lucide-react'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { appointmentStatusLabel, appointmentStatusLabels, appointmentStatusTone, appointmentStatusTones, arrivalTime, hasStarted, isToday } from '../agenda/appointmentStatus'
import { attendAppointment, cancelAppointment, deleteAgendaEntry, markNoShow, registerArrival, getAgendaMonth, getMedicalAppointments, getPendingRequests, programRequest, registerClinicalData, updateAgendaEntry, type AgendaEntry, type AgendaSlot, type MedicalView, type AttendAppointmentPayload, type ClinicalDataPayload } from '../agenda/agendaService'
import { durationMinutes, entryTone, formatDuration, initialsOf, weekdayOf } from '../agenda/agendaDisplay'
import { BusySlots, ClinicHoursHint, ScheduleHint } from '../agenda/AgendaScheduleHints'
import { agendaUpdatePayload, slotChanged } from '../agenda/agendaPayload'
import { medicalSlotIssue } from '../agenda/clinicHours'
import { useDaySchedule } from '../agenda/useDaySchedule'
import { ServiceSelect } from '../agenda/ServiceSelect'
import { addMinutes } from '../agenda/agendaDisplay'
import { markClinicalQueriesStale, useClinicalQuery } from '../../services/clinicalQuery'
import { useClinicalViewState } from '../../services/clinicalViewState'
import '../agenda/agenda.css'
import './medical-appointments.css'
import { PatientRecordLink } from '../patients/PatientRecordLink'
import { useAuth } from '../auth/authContext'
import { canAgenda } from '../auth/roleAccess'
import { useLocation, useNavigate } from 'react-router-dom'
import { readAppointmentFocus } from '../agenda/appointmentLink'
import { applyFormat, titleCaseSearch } from '../../utils/personFormat'

type PageState = { kind: 'loading' } | { kind: 'ready'; entries: AgendaEntry[]; pending: AgendaEntry[] } | { kind: 'error'; message: string }
type DialogKind = 'program' | 'edit' | 'clinical' | 'cancel' | 'noShow' | 'attend' | 'delete'
type DialogState = { kind: DialogKind; entry: AgendaEntry }
type StatusFilter = MedicalView
const isMedicalView = (value: unknown): value is MedicalView => value === 'por_atender' || value === 'completada' || value === 'cancelada'
// Vista de una cita según su estado: las completadas y canceladas salen de «Por atender».
const viewOf = (estado: AgendaEntry['estado'] | undefined): MedicalView => estado === 'completada' || estado === 'cancelada' ? estado : 'por_atender'
type AppointmentValues = AgendaSlot & { descripcion?: string | null; servicio_id?: string | null }
const inputClass = 'admin-input mt-1 w-full text-sm'
const dialogTitles: Record<DialogKind, string> = {
  program: 'Programar solicitud', edit: 'Editar cita médica', clinical: 'Datos clínicos',
  cancel: 'Cancelar cita médica', noShow: 'Registrar inasistencia', attend: 'Atender cita', delete: 'Eliminar registro',
}
// Una cita programada se atiende en un solo paso (datos clínicos + cobro). Ya completada, solo se corrigen los datos clínicos.
const primaryAction = (entry: AgendaEntry): 'clinical' | 'attend' | null => {
  if (entry.estado === 'programada') return 'attend'
  return entry.estado === 'completada' && entry.paciente_id ? 'clinical' : null
}
const two = (value: number) => String(value).padStart(2, '0')
const dateKey = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
const patientName = (entry: AgendaEntry) => entry.paciente?.nombres ?? entry.nombre_reserva ?? 'Paciente no disponible'
const hours = (entry: AgendaEntry) => entry.hora_inicio && entry.hora_fin ? `${entry.hora_inicio.slice(0, 5)}–${entry.hora_fin.slice(0, 5)}` : null

function errorMessage(error: unknown): string {
  if (isAxiosError(error)) {
    if (!error.response) return 'No fue posible comunicarse con el servidor.'
    if ([403, 404, 409, 422].includes(error.response.status)) {
      const message = (error.response.data as { message?: unknown } | undefined)?.message
      if (typeof message === 'string' && message.trim()) return message
    }
  }
  return 'No fue posible completar la operación. Inténtalo de nuevo.'
}

/** Ficha breve del paciente y el horario actual, reutilizada en los diálogos. */
function AppointmentContext({ entry, showPatient = true }: { entry: AgendaEntry; showPatient?: boolean }) {
  return <div className="medical-context agenda-tones" data-agenda-tone={entryTone(entry)}>
    {showPatient ? <div className="flex min-w-0 items-center gap-3"><span aria-hidden="true" className="medical-avatar">{initialsOf(patientName(entry))}</span><div className="min-w-0"><p className="truncate text-sm font-semibold text-ink-950">{patientName(entry)}</p><p className="admin-muted text-xs">{entry.paciente_id ? `Código: ${entry.paciente?.codigo_paciente ?? 'No disponible'}` : 'Reserva'}</p></div></div> : null}
    {entry.fecha ? <p className="medical-context-when"><CalendarClock aria-hidden="true" size={15}/><span><span className="capitalize">{weekdayOf(entry.fecha)}</span>, {formatDate(entry.fecha)} · {hours(entry) ?? 'Sin horario'}</span></p> : null}
  </div>
}

function ProgramRequestCalendar({ value, onChange }: { value: string; onChange: (date: string) => void }) {
  const today = new Date()
  const initial = value ? new Date(`${value}T12:00:00`) : today
  const [visibleMonth, setVisibleMonth] = useState({ year: initial.getFullYear(), month: initial.getMonth() + 1 })
  const [focusedDate, setFocusedDate] = useState(value || dateKey(today))
  const calendarRef = useRef<HTMLDivElement>(null)
  const pendingFocus = useRef<string | null>(null)
  const monthPrefix = `${visibleMonth.year}-${two(visibleMonth.month)}`
  const monthLabel = new Intl.DateTimeFormat('es-EC', { month: 'long', year: 'numeric' }).format(new Date(visibleMonth.year, visibleMonth.month - 1, 1))
  const dayCount = new Date(visibleMonth.year, visibleMonth.month, 0).getDate()
  const offset = (new Date(visibleMonth.year, visibleMonth.month - 1, 1).getDay() + 6) % 7
  const tabStop = focusedDate.startsWith(monthPrefix) ? focusedDate : value.startsWith(monthPrefix) ? value : dateKey(new Date(visibleMonth.year, visibleMonth.month - 1, 1))

  useEffect(() => {
    if (!pendingFocus.current) return
    calendarRef.current?.querySelector<HTMLButtonElement>(`[data-calendar-day="${pendingFocus.current}"]`)?.focus()
    pendingFocus.current = null
  }, [focusedDate, visibleMonth])

  const shiftMonth = (change: number) => {
    const next = new Date(visibleMonth.year, visibleMonth.month - 1 + change, 1)
    setVisibleMonth({ year: next.getFullYear(), month: next.getMonth() + 1 })
    setFocusedDate(dateKey(next))
  }
  const moveFocus = (event: KeyboardEvent<HTMLButtonElement>, day: number) => {
    const shifts: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
    let next: Date
    if (event.key in shifts) next = new Date(visibleMonth.year, visibleMonth.month - 1, day + shifts[event.key])
    else if (event.key === 'Home') next = new Date(visibleMonth.year, visibleMonth.month - 1, day - ((offset + day - 1) % 7))
    else if (event.key === 'End') next = new Date(visibleMonth.year, visibleMonth.month - 1, day + (6 - ((offset + day - 1) % 7)))
    else return
    event.preventDefault()
    const key = dateKey(next)
    pendingFocus.current = key
    setFocusedDate(key)
    if (next.getMonth() + 1 !== visibleMonth.month || next.getFullYear() !== visibleMonth.year) setVisibleMonth({ year: next.getFullYear(), month: next.getMonth() + 1 })
  }

  return <div aria-label="Fecha" className="sm:col-span-2" ref={calendarRef} role="group">
    <p className="text-sm font-medium text-ink-950">Fecha</p>
    <div className="medical-mini-calendar mt-1">
      <div className="mb-3 flex items-center justify-between gap-2"><button aria-label="Mes anterior" className="admin-secondary grid size-10 place-items-center rounded-lg" onClick={() => shiftMonth(-1)} type="button"><ChevronLeft aria-hidden="true" size={18}/></button><p aria-live="polite" className="text-sm font-bold capitalize text-ink-950">{monthLabel}</p><button aria-label="Mes siguiente" className="admin-secondary grid size-10 place-items-center rounded-lg" onClick={() => shiftMonth(1)} type="button"><ChevronRight aria-hidden="true" size={18}/></button></div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-[color:var(--ds-text-meta)]">{['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((label, index) => <span aria-hidden="true" key={index}>{label}</span>)}{Array.from({ length: offset }, (_, index) => <span aria-hidden="true" key={`empty-${index}`}/>)}{Array.from({ length: dayCount }, (_, index) => {
        const day = index + 1
        const key = `${monthPrefix}-${two(day)}`
        const selected = value === key
        const isToday = dateKey(today) === key
        return <button aria-current={isToday ? 'date' : undefined} aria-label={`Seleccionar ${day} de ${monthLabel}`} aria-pressed={selected} className={`medical-mini-day min-h-10 rounded-lg border text-sm font-semibold sm:min-h-11${selected ? ' is-selected' : isToday ? ' is-today' : ''}`} data-calendar-day={key} data-dialog-initial={key === tabStop ? true : undefined} key={key} onClick={() => { setFocusedDate(key); onChange(key) }} onKeyDown={(event) => moveFocus(event, day)} tabIndex={key === tabStop ? 0 : -1} type="button">{day}</button>
      })}</div>
    </div>
    <p className="admin-muted mt-2 text-xs">{value ? `Fecha seleccionada: ${formatDate(value)}` : 'Selecciona un día para programar la solicitud.'}</p>
  </div>
}

function AppointmentDialogForm({ dialog, busy, error, onSave, onCancel }: {
  dialog: DialogState; busy: boolean; error: string | null;
  onSave: (values?: AppointmentValues) => Promise<void>; onCancel: () => void
}) {
  const [fecha, setFecha] = useState(dialog.kind === 'edit' ? dialog.entry.fecha?.slice(0, 10) ?? '' : '')
  const [inicio, setInicio] = useState(dialog.entry.hora_inicio?.slice(0, 5) ?? '')
  const [fin, setFin] = useState(dialog.entry.hora_fin?.slice(0, 5) ?? '')
  const [descripcion, setDescripcion] = useState(dialog.entry.descripcion ?? '')
  const [serviceId, setServiceId] = useState(dialog.entry.servicio_id ?? '')
  const [serviceMinutes, setServiceMinutes] = useState<number | null>(dialog.entry.servicio?.duracion_minutos ?? null)
  const [validation, setValidation] = useState<string | null>(null)
  // Con un servicio elegido, la hora de fin se calcula sola a partir de su duración (sigue siendo editable).
  const changeStart = (value: string) => { setInicio(value); if (serviceMinutes && value) setFin(addMinutes(value, serviceMinutes) ?? fin) }
  const serviceChanged = serviceId !== (dialog.entry.servicio_id ?? '')
  const confirmation = ['cancel', 'noShow', 'delete'].includes(dialog.kind)
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    if (confirmation) { void onSave(); return }
    if (!fecha || !inicio || !fin || fin <= inicio) {
      setValidation('Revisa la fecha y el horario. La hora final debe ser posterior a la inicial.')
      return
    }
    // Etapa 7.1 · el backend valida el horario de atención al reprogramar una cita (PUT), no al programar una solicitud.
    const issue = dialog.kind === 'edit' && slotChanged(dialog.entry, { fecha, hora_inicio: inicio, hora_fin: fin }) ? medicalSlotIssue(fecha, inicio, fin) : null
    if (issue) { setValidation(issue); return }
    setValidation(null)
    void onSave({ fecha, hora_inicio: inicio, hora_fin: fin, ...(dialog.kind === 'edit' ? { descripcion: descripcion.trim() || null } : {}), ...(serviceChanged ? { servicio_id: serviceId || null } : {}) })
  }
  const schedule = useDaySchedule(confirmation ? '' : fecha, dialog.entry.id)
  return <form aria-label={dialog.kind === 'program' ? 'Programar solicitud' : 'Datos de agenda'} className={`medical-appointment-form${dialog.kind === 'edit' ? ' medical-appointment-edit' : ''}`} noValidate onSubmit={submit}>
    {confirmation && dialog.entry.nombre_reserva ? <p className="admin-muted mb-3 text-sm">{dialog.entry.nombre_reserva} · Reserva</p> : null}
    {confirmation ? <div className="space-y-3"><AppointmentContext entry={dialog.entry} showPatient={!dialog.entry.nombre_reserva}/><div className="agenda-confirm"><AlertTriangle aria-hidden="true" className="shrink-0" size={20}/><div><p className="text-sm font-semibold">{dialog.kind === 'delete' ? '¿Eliminar este registro de agenda?' : dialog.kind === 'noShow' ? '¿El paciente no asistió a esta cita?' : '¿Cancelar esta cita médica?'}</p><p className="mt-1 text-sm">{dialog.kind === 'delete' ? 'Esta acción no se puede deshacer.' : dialog.kind === 'noShow' ? 'La cita se cerrará como «No asistió», sin cobro, y quedará en el historial del paciente.' : 'La cita quedará como cancelada y su horario se liberará.'}</p></div></div></div> : <div className="grid gap-4 sm:grid-cols-2">
      {dialog.kind === 'edit' ? <><div className="flex min-w-0 items-center gap-3 rounded-xl border border-[color:var(--ds-border)] bg-[color:var(--ds-surface-tint)] px-3 py-2.5 sm:col-span-2"><span aria-hidden="true" className="medical-avatar">{initialsOf(patientName(dialog.entry))}</span><div className="min-w-0"><p className="truncate text-sm font-semibold text-ink-950">{patientName(dialog.entry)}</p><p className="admin-muted text-xs">{dialog.entry.paciente_id ? `Código: ${dialog.entry.paciente?.codigo_paciente ?? 'No disponible'}` : 'Reserva'}</p></div>{dialog.entry.estado ? <StatusBadge className="ml-auto shrink-0" tone={appointmentStatusTones[dialog.entry.estado]}>{appointmentStatusLabels[dialog.entry.estado]}</StatusBadge> : null}</div><p className="admin-muted text-sm sm:col-span-2">Reprograma la fecha o el horario, o actualiza la descripción de la cita.</p><label className="text-sm font-medium text-ink-950 sm:col-span-2">Fecha de la cita *<input className={inputClass} data-dialog-initial onChange={(event) => setFecha(event.target.value)} required type="date" value={fecha}/></label></> : <><div className="sm:col-span-2"><AppointmentContext entry={dialog.entry}/></div><ProgramRequestCalendar onChange={setFecha} value={fecha}/></>}
      <div className="sm:col-span-2"><BusySlots schedule={schedule}/></div>
      <ServiceSelect className="sm:col-span-2" disabled={busy} onChange={(id, service) => { setServiceId(id); const minutes = service?.duracion_minutos ?? null; setServiceMinutes(minutes); if (minutes && inicio) setFin(addMinutes(inicio, minutes) ?? fin) }} value={serviceId}/>
      <label className="text-sm font-medium text-ink-950">Hora de inicio<input className={inputClass} onChange={(event) => changeStart(event.target.value)} required type="time" value={inicio}/></label>
      <label className="text-sm font-medium text-ink-950">Hora de fin<input className={inputClass} onChange={(event) => setFin(event.target.value)} required type="time" value={fin}/></label>
      <ScheduleHint end={fin} schedule={schedule} start={inicio}/>
      <ClinicHoursHint advisory={dialog.kind === 'program' && fecha && inicio && fin ? (medicalSlotIssue(fecha, inicio, fin) ? 'Fuera del horario de atención: el servidor admite programar la solicitud, pero conviene revisarlo.' : null) : null}/>
      {dialog.kind === 'edit' ? <label className="text-sm font-medium text-ink-950 sm:col-span-2">Descripción<textarea className={inputClass} onChange={(event) => setDescripcion(event.target.value)} rows={3} value={descripcion}/></label> : null}
    </div>}
    {validation || error ? <p className="admin-notice admin-notice-error mt-4" role="alert">{validation ?? error}</p> : null}
    <div className={`medical-appointment-form-actions sticky bottom-0 z-10 flex flex-wrap gap-3 border-t border-[color:var(--ds-border)] bg-white ${dialog.kind === 'edit' ? 'mt-5 pt-4' : 'mt-6 pt-5'}`}><button className={buttonClassName({ variant: confirmation ? 'danger' : 'primary', className: 'min-h-11 px-5' })} disabled={busy} type="submit">{dialog.kind === 'edit' ? <Save aria-hidden="true" size={16}/> : null}{busy ? 'Guardando…' : confirmation ? 'Confirmar' : dialog.kind === 'edit' ? 'Guardar cambios' : 'Guardar'}</button><button className={buttonClassName({ variant: 'secondary', className: 'min-h-11 px-5' })} disabled={busy} onClick={onCancel} type="button">{dialog.kind === 'edit' ? <X aria-hidden="true" size={16}/> : null}Cancelar</button></div>
  </form>
}

/**
 * Atender la cita en un solo paso. Con paciente registrado pide diagnóstico y tratamiento; el cobro (actividad y
 * precio) llega rellenado desde el servicio del catálogo y se puede ajustar. Una reserva solo cobra.
 */
function AttendAppointmentForm({ entry, busy, error, onSave, onCancel }: {
  entry: AgendaEntry; busy: boolean; error: string | null;
  onSave: (values: AttendAppointmentPayload) => Promise<void>; onCancel: () => void
}) {
  const clinical = Boolean(entry.paciente_id)
  const [diagnostico, setDiagnostico] = useState(entry.diagnostico ?? '')
  const [tratamiento, setTratamiento] = useState(entry.tratamiento ?? '')
  const [observacion, setObservacion] = useState(entry.observacion ?? '')
  const [serviceId, setServiceId] = useState(entry.servicio_id ?? '')
  const [actividad, setActividad] = useState(entry.servicio?.nombre ?? '')
  const [precio, setPrecio] = useState(entry.servicio?.precio ?? '')
  const [validation, setValidation] = useState<string | null>(null)
  const missingClinical = clinical && (!diagnostico.trim() || !tratamiento.trim())
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    if (missingClinical) { setValidation('El diagnóstico y el tratamiento son obligatorios.'); return }
    const name = actividad.trim()
    if (!name || name.length > 255) { setValidation('Indica la actividad realizada (máximo 255 caracteres).'); return }
    const amount = Number(precio)
    if (!/^\d+(?:\.\d{1,2})?$/.test(precio) || !Number.isFinite(amount) || amount > 99999999.99) {
      setValidation('Ingresa un precio válido con hasta dos decimales.'); return
    }
    setValidation(null)
    void onSave({
      ...(clinical ? { diagnostico: diagnostico.trim(), tratamiento: tratamiento.trim(), observacion: observacion.trim() || null } : {}),
      servicio_id: serviceId || null, actividad: name, precio: amount,
    })
  }
  const clear = () => setValidation(null)
  return <form aria-label="Atender cita" className="medical-appointment-form medical-appointment-attend" noValidate onSubmit={submit}>
    <AppointmentContext entry={entry}/>
    {clinical ? <fieldset className="medical-attend-section"><legend><Stethoscope aria-hidden="true" size={16}/>Atención</legend><div className="grid gap-4">
      <label className="text-sm font-medium text-ink-950">Diagnóstico *<textarea aria-describedby={validation && !diagnostico.trim() ? 'attend-error' : undefined} aria-invalid={Boolean(validation && !diagnostico.trim())} className={inputClass} data-dialog-initial disabled={busy} onChange={(event) => { setDiagnostico(event.target.value); clear() }} required rows={2} value={diagnostico}/></label>
      <label className="text-sm font-medium text-ink-950">Tratamiento *<textarea aria-describedby={validation && !tratamiento.trim() ? 'attend-error' : undefined} aria-invalid={Boolean(validation && !tratamiento.trim())} className={inputClass} disabled={busy} onChange={(event) => { setTratamiento(event.target.value); clear() }} required rows={2} value={tratamiento}/></label>
      <label className="text-sm font-medium text-ink-950">Observación <span className="admin-muted font-normal">(opcional)</span><textarea className={inputClass} disabled={busy} onChange={(event) => setObservacion(event.target.value)} rows={2} value={observacion}/></label>
    </div></fieldset> : null}
    <fieldset className="medical-attend-section"><legend><ClipboardList aria-hidden="true" size={16}/>Cobro</legend><div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_170px]">
      <ServiceSelect className="sm:col-span-2" disabled={busy} onChange={(id, service) => { setServiceId(id); if (service) { setActividad(service.nombre); if (service.precio !== null) setPrecio(service.precio) } clear() }} value={serviceId}/>
      <label className="text-sm font-medium text-ink-950">Actividad realizada<input className={inputClass} data-dialog-initial={clinical ? undefined : true} disabled={busy} maxLength={255} onChange={(event) => { setActividad(event.target.value); clear() }} placeholder="Ej. limpieza dental" type="text" value={actividad}/></label>
      <div><label className="block text-sm font-medium text-ink-950" htmlFor="attend-appointment-price">Precio</label><span className="medical-money mt-1"><span aria-hidden="true">$</span><input className="admin-input w-full text-sm" disabled={busy} id="attend-appointment-price" inputMode="decimal" max="99999999.99" min="0" onChange={(event) => { setPrecio(event.target.value); clear() }} placeholder="0.00" step="0.01" type="number" value={precio}/></span></div>
    </div><p className="admin-muted mt-3 text-xs">Al guardar, la cita queda completada y el cobro aparece en Actividades y Caja.</p></fieldset>
    {validation || error ? <p className="admin-notice admin-notice-error mt-4" id={validation ? 'attend-error' : undefined} role="alert">{validation ?? error}</p> : null}
    <div className="medical-appointment-form-actions sticky bottom-0 z-10 mt-5 flex flex-wrap gap-3 border-t border-[color:var(--ds-border)] bg-white pt-4"><button className={buttonClassName({ className: 'min-h-11 px-5' })} disabled={busy} type="submit"><Save aria-hidden="true" size={16}/>{busy ? 'Guardando…' : 'Completar cita'}</button><button className={buttonClassName({ variant: 'secondary', className: 'min-h-11 px-5' })} disabled={busy} onClick={onCancel} type="button">Cancelar</button></div>
  </form>
}

function ClinicalDataForm({ entry, busy, error, onSave, onCancel }: {
  entry: AgendaEntry; busy: boolean; error: string | null;
  onSave: (values: ClinicalDataPayload) => Promise<void>; onCancel: () => void
}) {
  const [diagnostico, setDiagnostico] = useState(entry.diagnostico ?? '')
  const [tratamiento, setTratamiento] = useState(entry.tratamiento ?? '')
  const [observacion, setObservacion] = useState(entry.observacion ?? '')
  const [validation, setValidation] = useState<string | null>(null)
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    if (!diagnostico.trim() || !tratamiento.trim()) {
      setValidation('El diagnóstico y el tratamiento son obligatorios.')
      return
    }
    setValidation(null)
    void onSave({ diagnostico: diagnostico.trim(), tratamiento: tratamiento.trim(), observacion: observacion.trim() || null })
  }
  return <form aria-label="Datos clínicos de la cita" className="medical-appointment-form medical-appointment-clinical" noValidate onSubmit={submit}>
    <p className="admin-muted mb-4 flex items-center gap-2 text-sm"><Stethoscope aria-hidden="true" className="text-clinic-600" size={18}/> Actualiza el diagnóstico, tratamiento y observación.</p>
    <div className="mb-5 grid gap-2 sm:grid-cols-2">
      <div className="flex min-w-0 items-center gap-3 rounded-xl border border-[color:var(--ds-border)] bg-[color:var(--ds-surface-tint)] px-3 py-3"><span aria-hidden="true" className="medical-avatar">{initialsOf(patientName(entry))}</span><div className="min-w-0"><p className="truncate font-semibold text-ink-950">{patientName(entry)}</p><p className="admin-muted text-xs">Código: {entry.paciente?.codigo_paciente ?? (entry.paciente_id ? 'No disponible' : 'Reserva')}</p></div></div>
      <div className="flex min-w-0 items-center gap-3 rounded-xl border border-[color:var(--ds-border)] bg-[color:var(--ds-surface-tint)] px-3 py-3"><CalendarDays aria-hidden="true" className="shrink-0 text-clinic-600" size={20}/><div className="min-w-0"><p className="admin-muted text-xs">Fecha de la cita</p><p className="font-semibold text-ink-950">{entry.fecha ? formatDate(entry.fecha) : 'Fecha no disponible'}</p></div></div>
    </div>
    <div className="grid gap-4">
      <label className="text-sm font-medium text-ink-950">Diagnóstico * <span className="admin-muted font-normal">(obligatorio)</span><textarea aria-describedby={validation && !diagnostico.trim() ? 'clinical-data-error' : undefined} aria-invalid={Boolean(validation && !diagnostico.trim())} className={inputClass} data-dialog-initial onChange={(event) => { setDiagnostico(event.target.value); setValidation(null) }} required rows={2} value={diagnostico}/></label>
      <label className="text-sm font-medium text-ink-950">Tratamiento * <span className="admin-muted font-normal">(obligatorio)</span><textarea aria-describedby={validation && !tratamiento.trim() ? 'clinical-data-error' : undefined} aria-invalid={Boolean(validation && !tratamiento.trim())} className={inputClass} onChange={(event) => { setTratamiento(event.target.value); setValidation(null) }} required rows={2} value={tratamiento}/></label>
      <label className="text-sm font-medium text-ink-950">Observación <span className="admin-muted font-normal">(opcional)</span><textarea className={inputClass} onChange={(event) => setObservacion(event.target.value)} rows={2} value={observacion}/></label>
    </div>
    {validation || error ? <p className="admin-notice admin-notice-error mt-4" id={validation ? 'clinical-data-error' : undefined} role="alert">{validation ?? error}</p> : null}
    <div className="medical-appointment-form-actions mt-5 flex flex-wrap gap-3 border-t border-[color:var(--ds-border)] pt-5"><button className={buttonClassName({ className: 'min-h-11 px-5' })} disabled={busy} type="submit"><Save aria-hidden="true" size={16}/>{busy ? 'Guardando…' : 'Guardar cambios'}</button><button className={buttonClassName({ variant: 'secondary', className: 'min-h-11 px-5' })} disabled={busy} onClick={onCancel} type="button"><X aria-hidden="true" size={16}/>Cancelar</button></div>
  </form>
}

function AppointmentDetails({ entry, onClose, onAction, onArrival, receptionAccess = false, busy = false, clinicalAccess = true }: {
  entry: AgendaEntry; onClose: () => void; onAction: (kind: DialogKind, trigger: HTMLElement) => void
  /** Recepción: registrar o deshacer la llegada del paciente (sin diálogo). */
  onArrival?: (presente: boolean) => void; receptionAccess?: boolean; busy?: boolean
  /** Etapa 7.1 · datos clínicos y completar (Caja) solo para la doctora; la asistente reprograma y cancela. */
  clinicalAccess?: boolean
}) {
  const panelRef = useRef<HTMLElement>(null)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [exiting, setExiting] = useState(false)
  const action = clinicalAccess ? primaryAction(entry) : null
  const minutes = durationMinutes(entry.hora_inicio, entry.hora_fin)
  const requestClose = useCallback(() => {
    if (closeTimer.current) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true) { onClose(); return }
    setExiting(true)
    closeTimer.current = setTimeout(onClose, 290)
  }, [onClose])
  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current) }, [])
  useEffect(() => {
    panelRef.current?.querySelector<HTMLElement>('[data-detail-initial]')?.focus()
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onEscape = (event: globalThis.KeyboardEvent) => {
      if (document.querySelector('[aria-modal="true"]')) return
      if (event.key === 'Escape') { event.preventDefault(); requestClose() }
      if (event.key !== 'Tab' || !panelRef.current) return
      const controls = [...panelRef.current.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex="0"]')]
      if (!controls.length) return
      if (event.shiftKey && document.activeElement === controls[0]) { event.preventDefault(); controls.at(-1)?.focus() }
      else if (!event.shiftKey && document.activeElement === controls.at(-1)) { event.preventDefault(); controls[0].focus() }
    }
    document.addEventListener('keydown', onEscape)
    return () => { document.removeEventListener('keydown', onEscape); document.body.style.overflow = previousOverflow }
  }, [entry.id, requestClose])

  return createPortal(<>
    <button aria-label="Cerrar detalles de la cita" className="medical-appointment-backdrop fixed inset-0 z-40 bg-ink-950/45 backdrop-blur-[2px]" data-exiting={exiting} onClick={requestClose} tabIndex={-1} type="button"/>
    <aside aria-label="Detalles de la cita" className="medical-appointment-panel agenda-tones fixed inset-y-0 right-0 z-[45] flex w-full flex-col overflow-hidden border-l border-[color:var(--ds-border)] bg-white shadow-[-18px_0_48px_rgba(14,56,57,.18)] sm:w-[min(520px,100vw)] sm:rounded-l-[20px]" data-exiting={exiting} data-agenda-tone={entryTone(entry)} ref={panelRef} role="region">
      <header className="medical-detail-header flex shrink-0 items-start justify-between gap-3 px-5 py-4 sm:px-6"><div><p className="admin-kicker">Cita médica</p><h3 className="mt-1 text-xl font-bold text-ink-950">Detalles de la cita</h3><p className="admin-muted mt-1 text-sm">{entry.paciente_id ? 'Información clínica del paciente.' : 'Reserva sin cuenta ni historial clínico.'}</p></div><button aria-label="Cerrar detalles" className="admin-secondary grid size-10 shrink-0 place-items-center rounded-lg" data-detail-initial onClick={requestClose} type="button"><X aria-hidden="true" size={18}/></button></header>
      <div aria-label={entry.paciente_id ? 'Información clínica de la cita' : 'Información de la reserva'} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6" role="region" tabIndex={0}>
        <div className="medical-detail-hero"><span aria-hidden="true" className="medical-avatar medical-avatar-lg">{initialsOf(patientName(entry))}</span><div className="min-w-0 flex-1"><p className="break-words text-base font-bold text-ink-950">{patientName(entry)}</p><p className="admin-muted text-sm">{entry.paciente_id ? `Código: ${entry.paciente?.codigo_paciente ?? 'No disponible'}` : 'Reserva'}</p><PatientRecordLink name={patientName(entry)} patientId={entry.paciente_id}/></div>{entry.estado ? <StatusBadge dot tone={appointmentStatusTone(entry) ?? 'pending'}>{appointmentStatusLabel(entry)}</StatusBadge> : <span className="admin-muted text-sm">Estado no disponible</span>}</div>
        {entry.estado === 'programada' && entry.llegada_en ? <p className="medical-arrival-note" role="status"><Armchair aria-hidden="true" size={16}/>El paciente llegó{arrivalTime(entry) ? ` a las ${arrivalTime(entry)}` : ''} y está en espera.</p> : null}
        <dl className="mt-4 grid gap-2 sm:grid-cols-2"><div className="medical-detail-when"><dt><CalendarDays aria-hidden="true" size={16}/>Fecha de la cita</dt><dd>{entry.fecha ? <><span className="capitalize">{weekdayOf(entry.fecha)}</span>, {formatDate(entry.fecha)}</> : 'No disponible'}</dd></div><div className="medical-detail-when"><dt><Clock3 aria-hidden="true" size={16}/>Horario</dt><dd>{hours(entry) ?? 'No disponible'}{minutes ? <span className="medical-detail-duration"> · {formatDuration(minutes)}</span> : null}</dd></div></dl>
        <div className="mt-6 flex items-center gap-2 border-b border-[color:var(--ds-border)] pb-3 text-sm font-bold text-ink-950"><ClipboardList aria-hidden="true" className="text-clinic-600" size={18}/> Información de la cita</div>
        <dl>{([['Descripción', entry.descripcion, FileText], ['Diagnóstico', entry.diagnostico, Stethoscope], ['Tratamiento', entry.tratamiento, HeartPulse], ['Observación', entry.observacion, ClipboardList]] as const).filter(([label]) => label === 'Descripción' || (entry.paciente_id && clinicalAccess)).map(([label, value, Icon]) => <div className="medical-detail-field" key={label}><dt><Icon aria-hidden="true" className="shrink-0 text-[color:var(--ds-slate-400)]" size={16}/>{label}</dt><dd className={value?.trim() ? '' : 'is-empty'}>{value?.trim() || 'Sin datos registrados'}</dd></div>)}</dl>
      </div>
      <footer className="medical-detail-footer shrink-0 space-y-2 p-5 sm:px-6">
        {action ? <button className={buttonClassName({ block: true, className: 'min-h-11' })} onClick={(event) => onAction(action, event.currentTarget)} type="button"><Stethoscope aria-hidden="true" size={17}/>{action === 'attend' ? 'Atender cita' : 'Editar datos clínicos'}</button> : null}
        {receptionAccess && onArrival && entry.estado === 'programada' && isToday(entry) ? entry.llegada_en
          ? <button className={buttonClassName({ variant: 'secondary', block: true, className: 'min-h-11' })} disabled={busy} onClick={() => onArrival(false)} type="button"><Undo2 aria-hidden="true" size={16}/>Deshacer llegada</button>
          : <button className={buttonClassName({ variant: action ? 'secondary' : 'primary', block: true, className: 'min-h-11' })} disabled={busy} onClick={() => onArrival(true)} type="button"><Armchair aria-hidden="true" size={16}/>Paciente llegó</button> : null}
        {entry.estado === 'programada' ? <button className={buttonClassName({ variant: 'secondary', block: true, className: 'min-h-11' })} onClick={(event) => onAction('edit', event.currentTarget)} type="button"><CalendarClock aria-hidden="true" size={16}/>Reprogramar cita</button> : null}
        {receptionAccess && entry.estado === 'programada' && !entry.llegada_en && hasStarted(entry) ? <button className={buttonClassName({ variant: 'danger-outline', block: true, className: 'min-h-11' })} onClick={(event) => onAction('noShow', event.currentTarget)} type="button"><UserX aria-hidden="true" size={16}/>No asistió</button> : null}
        {entry.estado === 'programada' ? <button className={buttonClassName({ variant: 'danger-outline', block: true, className: 'min-h-11' })} onClick={(event) => onAction('cancel', event.currentTarget)} type="button"><CalendarX2 aria-hidden="true" size={16}/>Cancelar cita</button> : null}
      </footer>
    </aside>
  </>, document.body)
}

export function MedicalAppointmentsPage() {
  const { user } = useAuth()
  // Etapa 7.1 · backend 3a383c2: la asistente gestiona citas; datos clínicos, completar y eliminar son de la doctora.
  const canClinical = canAgenda(user?.role, 'registrarDatosClinicos') && canAgenda(user?.role, 'completarCita') && canAgenda(user?.role, 'verDatosClinicos')
  const canDelete = canAgenda(user?.role, 'eliminar')
  const canReception = canAgenda(user?.role, 'recepcion')
  const now = new Date()
  const [month, setMonth] = useClinicalViewState('appointments.month', () => ({ year: now.getFullYear(), value: now.getMonth() + 1 }))
  const [storedView, setStatusFilter] = useClinicalViewState<StatusFilter>('appointments.view', () => 'por_atender')
  const statusFilter: StatusFilter = isMedicalView(storedView) ? storedView : 'por_atender'
  const [dayFilter, setDayFilter] = useClinicalViewState<string>('appointments.day', () => 'todos')
  const [patientSearch, setPatientSearch] = useState('')
  // La búsqueda se envía al servidor cuando se deja de escribir.
  const [searchQuery, setSearchQuery] = useState('')
  useEffect(() => {
    const timer = window.setTimeout(() => setSearchQuery(patientSearch.trim()), 300)
    return () => window.clearTimeout(timer)
  }, [patientSearch])
  const [filtersOpen, setFiltersOpen] = useState(false)
  // Etapa 7.1 · «Abrir solicitud» desde una notificación: abre la pestaña de solicitudes y resalta la indicada.
  const location = useLocation()
  const focusRequestId = typeof (location.state as { solicitud?: unknown } | null)?.solicitud === 'string' ? (location.state as { solicitud: string }).solicitud : null
  const [activeTab, setActiveTab] = useState<'appointments' | 'pending'>(() => focusRequestId ? 'pending' : 'appointments')
  const [menuAbove, setMenuAbove] = useState(false)
  const [dialog, setDialog] = useState<DialogState | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [arrivalError, setArrivalError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null)
  // Desde la Agenda o el Dashboard: llega una cita concreta y se abre su detalle sin volver a buscarla.
  const navigate = useNavigate()
  const focusAppointment = useRef(readAppointmentFocus(location.state))
  useEffect(() => {
    const target = focusAppointment.current
    if (!target) return
    const timer = window.setTimeout(() => {
      focusAppointment.current = null
      const [year, value] = (target.fecha ?? '').split('-').map(Number)
      if (year && value) setMonth({ year, value })
      // Con la lista paginada, se muestra el día y la vista de esa cita para que aparezca en la primera página.
      setDayFilter(target.fecha ? target.fecha.slice(0, 10) : 'todos')
      setStatusFilter(viewOf(target.estado))
      setPatientSearch('')
      setSearchQuery('')
      setActiveTab('appointments')
      setSelectedEntryId(target.id)
      navigate(location.pathname, { replace: true, state: null })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [location.pathname, navigate, setDayFilter, setMonth, setStatusFilter])
  const pendingMutation = useRef(false)
  const detailTrigger = useRef<HTMLElement | null>(null)
  const dialogTrigger = useRef<HTMLElement | null>(null)
  const focusAfterSave = useRef<DialogState | null>(null)
  const focusAfterCancel = useRef<DialogState | null>(null)
  const appointmentList = useRef<HTMLUListElement>(null)
  const pendingList = useRef<HTMLUListElement>(null)
  const pageHeading = useRef<HTMLHeadingElement>(null)
  // Paginación del servidor (20 por página). Cambiar de vista, mes, día o búsqueda vuelve a la página 1.
  const filterKey = JSON.stringify([statusFilter, month.year, month.value, dayFilter, searchQuery])
  const [pageState, setPageState] = useClinicalViewState('appointments.page', () => ({ key: filterKey, page: 1 }))
  const page = pageState.key === filterKey ? pageState.page : 1
  const setPage = (next: number) => setPageState({ key: filterKey, page: next })
  const listParams = { vista: statusFilter, mes: month.value, anio: month.year, ...(dayFilter !== 'todos' ? { fecha: dayFilter } : {}), ...(searchQuery ? { buscar: searchQuery } : {}), page }
  const agendaQuery = useClinicalQuery(['agenda', 'citas-medicas', listParams], (signal) => getMedicalAppointments(listParams, signal), { keepPrevious: true })
  const pendingQuery = useClinicalQuery(['agenda', 'pending'], getPendingRequests)
  // Mes completo en la caché compartida: lo usan los horarios ocupados al programar o reprogramar (no el listado).
  const monthQuery = useClinicalQuery(['agenda', month.value, month.year], (signal) => getAgendaMonth(month.value, month.year, signal))
  const state: PageState = agendaQuery.data ? { kind: 'ready', entries: agendaQuery.data.data, pending: pendingQuery.data ?? [] }
    : agendaQuery.isError ? { kind: 'error', message: errorMessage(agendaQuery.error) } : { kind: 'loading' }
  const load = async (): Promise<boolean> => {
    await markClinicalQueriesStale(['agenda'])
    const [agenda, pending] = await Promise.all([agendaQuery.refetch(), pendingQuery.refetch(), monthQuery.refetch()])
    return agenda.isSuccess && pending.isSuccess
  }

  const openDialog = (next: DialogState, trigger: HTMLElement) => { dialogTrigger.current = trigger; setActionError(null); setDialog(next) }
  const closeDialog = () => { if (pendingMutation.current) return; focusAfterCancel.current = dialog; setDialog(null); setActionError(null) }
  const closeDetails = useCallback(() => { setSelectedEntryId(null); detailTrigger.current?.focus() }, [])
  const save = async (values?: AppointmentValues, attention?: AttendAppointmentPayload) => {
    if (!dialog || pendingMutation.current) return
    pendingMutation.current = true; setBusy(true); setActionError(null)
    try {
      let message: string
      if (dialog.kind === 'program' && values) message = await programRequest(dialog.entry.id, { fecha: values.fecha, hora_inicio: values.hora_inicio, hora_fin: values.hora_fin, ...(values.servicio_id !== undefined ? { servicio_id: values.servicio_id } : {}) })
      else if (dialog.kind === 'edit' && values) message = await updateAgendaEntry(dialog.entry.id, agendaUpdatePayload(dialog.entry, { fecha: values.fecha, hora_inicio: values.hora_inicio, hora_fin: values.hora_fin, descripcion: values.descripcion ?? null, ...(values.servicio_id !== undefined ? { servicio_id: values.servicio_id } : {}) }))
      else if (dialog.kind === 'cancel') message = await cancelAppointment(dialog.entry.id)
      else if (dialog.kind === 'noShow') message = await markNoShow(dialog.entry.id)
      else if (dialog.kind === 'attend' && attention) message = await attendAppointment(dialog.entry.id, attention)
      else if (dialog.kind === 'delete') message = await deleteAgendaEntry(dialog.entry.id)
      else return
      void markClinicalQueriesStale(['dashboard-report'])
      void markClinicalQueriesStale(['reports'])
      if (['attend', 'edit', 'delete'].includes(dialog.kind)) {
        void markClinicalQueriesStale(['activities'])
        void markClinicalQueriesStale(['activities-total'])
        void markClinicalQueriesStale(['cash'])
      }
      if (await load()) { focusAfterSave.current = dialog; setSuccess(message); setDialog(null) }
      else setActionError('El cambio se confirmó, pero no fue posible actualizar las citas. Reintenta la consulta.')
    } catch (error) { setActionError(errorMessage(error)) }
    finally { pendingMutation.current = false; setBusy(false) }
  }
  // Recepción: la llegada es un toque, sin diálogo; el detalle se queda abierto con el estado nuevo.
  const saveArrival = async (entry: AgendaEntry, presente: boolean) => {
    if (pendingMutation.current) return
    pendingMutation.current = true; setBusy(true); setSuccess(null)
    try {
      const message = await registerArrival(entry.id, presente)
      void markClinicalQueriesStale(['dashboard-report'])
      await load()
      setSuccess(message)
    } catch (error) { setSuccess(null); setArrivalError(errorMessage(error)) }
    finally { pendingMutation.current = false; setBusy(false) }
  }
  const saveClinical = async (values: ClinicalDataPayload) => {
    if (dialog?.kind !== 'clinical' || pendingMutation.current) return
    pendingMutation.current = true; setBusy(true); setActionError(null)
    try {
      const message = await registerClinicalData(dialog.entry.id, values)
      void markClinicalQueriesStale(['reports'])
      if (await load()) { focusAfterSave.current = dialog; setSuccess(message); setDialog(null) }
      else setActionError('El cambio se confirmó, pero no fue posible actualizar las citas. Reintenta la consulta.')
    } catch (error) { setActionError(errorMessage(error)) }
    finally { pendingMutation.current = false; setBusy(false) }
  }

  // El servidor ya entrega la página filtrada y ordenada (por atender: de la más temprana; completadas/canceladas: la más reciente primero).
  const appointments = state.kind === 'ready' ? state.entries : []
  const listing = agendaQuery.data
  const appointmentDays = listing?.dias ?? []
  const counts = listing?.conteos ?? { por_atender: 0, completada: 0, cancelada: 0 }
  // Si la última cita de la última página se atendió, canceló o eliminó, la página queda vacía: se vuelve a la anterior.
  const pageOutOfRange = Boolean(listing && !agendaQuery.isPlaceholderData && listing.data.length === 0 && listing.current_page > listing.last_page)
  useEffect(() => {
    if (pageOutOfRange && listing) setPageState({ key: filterKey, page: listing.last_page })
  }, [filterKey, listing, pageOutOfRange, setPageState])
  const searchTerm = patientSearch.trim().normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('es-EC')
  const matchesPatient = (entry: AgendaEntry) => !searchTerm || `${entry.paciente?.nombres ?? ''} ${entry.paciente?.codigo_paciente ?? ''} ${entry.nombre_reserva ?? ''}`
    .normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('es-EC').includes(searchTerm)
  const selectedEntry = appointments.find((entry) => entry.id === selectedEntryId)
  // Si la cita seleccionada sale de la vista (reprogramada a otro mes, eliminada o filtrada), se olvida la selección
  // para que el panel no se reabra solo al volver a mostrarla.
  const selectionLost = Boolean(selectedEntryId && agendaQuery.data && !agendaQuery.isFetching && !selectedEntry)
  if (selectionLost) setSelectedEntryId(null)
  const pendingRequests = state.kind === 'ready' ? state.pending.filter(matchesPatient) : []
  // La solicitud pudo programarse o cancelarse después de la notificación: se avisa sin inventar su estado.
  const requestNotice = focusRequestId && pendingQuery.data && !pendingQuery.data.some((entry) => entry.id === focusRequestId) ? 'La solicitud de la notificación ya no está pendiente: se programó o el paciente la canceló.' : null
  const requestFocused = useRef(false)
  useEffect(() => {
    if (!focusRequestId || requestFocused.current || activeTab !== 'pending' || !pendingQuery.data) return
    requestFocused.current = true
    const row = Array.from(document.querySelectorAll<HTMLElement>('[data-request-id]')).find((element) => element.dataset.requestId === focusRequestId)
    if (row) { row.scrollIntoView?.({ block: 'center' }); row.querySelector<HTMLElement>('button')?.focus() }
  }, [activeTab, focusRequestId, pendingQuery.data])
  const todayKey = dateKey(now)
  const activeFilters = dayFilter !== 'todos' ? 1 : 0
  useEffect(() => {
    if (!agendaQuery.data || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    appointmentList.current?.animate?.([{ opacity: .68 }, { opacity: 1 }], { duration: 225, easing: 'ease-out' })
  }, [agendaQuery.data])
  useEffect(() => {
    if (!pendingQuery.data || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    pendingList.current?.animate?.([{ opacity: .68 }, { opacity: 1 }], { duration: 225, easing: 'ease-out' })
  }, [pendingQuery.data])
  useEffect(() => {
    const saved = focusAfterSave.current
    if (dialog || !saved) return
    focusAfterSave.current = null
    if (saved.kind === 'delete') { pageHeading.current?.focus(); return }
    if (selectedEntry?.id === saved.entry.id) {
      document.querySelector<HTMLElement>('[data-detail-initial]')?.focus()
      return
    }
    const card = [...document.querySelectorAll<HTMLElement>('[data-appointment-id]')]
      .find((item) => item.dataset.appointmentId === saved.entry.id)
    const details = card?.querySelector<HTMLElement>('[data-detail-trigger]')
    if (details) details.focus()
    else pageHeading.current?.focus()
  }, [dialog, selectedEntry])
  useEffect(() => {
    const cancelled = focusAfterCancel.current
    if (dialog || !cancelled) return
    focusAfterCancel.current = null
    if (dialogTrigger.current?.isConnected) { dialogTrigger.current.focus(); return }
    const card = [...document.querySelectorAll<HTMLElement>('[data-appointment-id]')]
      .find((item) => item.dataset.appointmentId === cancelled.entry.id)
    const menu = card?.querySelector<HTMLElement>('[data-menu-trigger]')
    if (menu) menu.focus()
    else pageHeading.current?.focus()
  }, [dialog])
  useEffect(() => {
    if (!openMenuId) return
    const close = (event: globalThis.MouseEvent | globalThis.KeyboardEvent) => {
      if (event instanceof globalThis.KeyboardEvent ? event.key === 'Escape' : !(event.target as HTMLElement | null)?.closest('[data-card-menu]')) setOpenMenuId(null)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close) }
  }, [openMenuId])
  const clearFilters = () => { const today = new Date(); setMonth({ year: today.getFullYear(), value: today.getMonth() + 1 }); setDayFilter('todos'); setStatusFilter('por_atender'); setPatientSearch('') }
  const resetViewFilters = () => { setDayFilter('todos'); setPatientSearch('') }
  const moveTab = (event: KeyboardEvent<HTMLDivElement>) => {
    const tabs = event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')
    const current = Array.from(tabs).indexOf(document.activeElement as HTMLButtonElement)
    const next = event.key === 'ArrowRight' ? (current + 1) % tabs.length : event.key === 'ArrowLeft' ? (current - 1 + tabs.length) % tabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1
    if (next < 0) return
    event.preventDefault()
    tabs[next].focus()
    tabs[next].click()
  }
  const monthLabel = new Intl.DateTimeFormat('es-EC', { month: 'long', year: 'numeric' }).format(new Date(month.year, month.value - 1, 1))
  const statusShortcuts = [
    { value: 'por_atender', label: 'Por atender', count: counts.por_atender, Icon: CalendarClock },
    { value: 'completada', label: 'Completadas', count: counts.completada, Icon: Stethoscope },
    { value: 'cancelada', label: 'Canceladas', count: counts.cancelada, Icon: CalendarX2 },
  ] as const
  const tone: Record<StatusFilter, string> = { por_atender: 'scheduled', completada: 'completed', cancelada: 'cancelled' }
  const viewTitle: Record<StatusFilter, string> = { por_atender: 'Citas por atender', completada: 'Citas completadas', cancelada: 'Citas canceladas' }
  return <div className="medical-page agenda-tones space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3"><div className="min-w-0"><p className="admin-kicker">Organización clínica</p><h1 className="admin-page-title mt-2 focus-visible:outline-2 focus-visible:outline-offset-2" ref={pageHeading} tabIndex={-1}>Citas médicas</h1><p className="admin-body mt-1">Consulta y gestión de las citas registradas en el período seleccionado.</p></div>
      {state.kind === 'ready' ? <div aria-label="Filtrar por estado" className="medical-shortcuts" role="group">{statusShortcuts.map(({ value, label, count, Icon }) => <button aria-pressed={statusFilter === value && activeTab === 'appointments'} className="medical-shortcut" data-agenda-tone={tone[value]} key={value} onClick={() => { setStatusFilter(value); setActiveTab('appointments') }} type="button"><Icon aria-hidden="true" size={15}/><span>{label}</span>{' '}<strong>{count}</strong></button>)}</div> : null}
    </header>
    {arrivalError ? <p className="admin-notice admin-notice-error" role="alert">{arrivalError}</p> : null}
    {success ? <p className="admin-success agenda-success rounded-xl p-4 text-sm" role="status"><Stethoscope aria-hidden="true" className="shrink-0" size={18}/>{success}</p> : null}
    {state.kind === 'ready' && (agendaQuery.isFetching || pendingQuery.isFetching) ? <p className="agenda-sync admin-muted text-sm" role="status"><span aria-hidden="true" className="admin-spinner"/>Actualizando citas…</p> : null}
    {state.kind === 'ready' && agendaQuery.isError ? <p className="admin-notice admin-notice-error" role="alert">{errorMessage(agendaQuery.error)} <button className="dashboard-retry" onClick={() => { void load() }} type="button">Reintentar</button></p> : null}
    <section aria-label="Filtros de citas médicas" className="admin-surface rounded-[20px] p-4 sm:p-5">
      <div className="medical-filters grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(220px,1.5fr)_minmax(150px,1fr)_minmax(150px,1fr)_auto] xl:items-end">
        <div className="flex items-end gap-2 md:col-span-2 xl:col-span-1"><label className="min-w-0 flex-1 text-sm font-medium text-ink-950">Buscar paciente<span className="relative mt-1 block"><Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[color:var(--ds-text-meta)]" size={18}/><input className="admin-input w-full min-w-0 text-sm" onChange={(event) => { applyFormat(event.target, titleCaseSearch); setPatientSearch(event.target.value) }} placeholder="Nombre o código" style={{ paddingLeft: 42 }} type="search" value={patientSearch}/></span></label><button aria-controls="medical-filters-extra" aria-expanded={filtersOpen} className="medical-filters-toggle admin-secondary relative grid size-12 shrink-0 place-items-center rounded-xl" onClick={() => setFiltersOpen((open) => !open)} type="button"><SlidersHorizontal aria-hidden="true" size={18}/><span className="sr-only">{filtersOpen ? 'Ocultar filtros' : 'Mostrar filtros'}</span>{activeFilters ? <span aria-hidden="true" className="medical-filters-count">{activeFilters}</span> : null}</button></div>
        <div className="medical-filters-extra grid gap-3 md:contents" data-open={filtersOpen} id="medical-filters-extra">
          <label className="min-w-0 text-sm font-medium text-ink-950">Mes<input className={inputClass} disabled={activeTab === 'pending'} onChange={(event) => { if (!event.target.value) return; const [year, value] = event.target.value.split('-').map(Number); setMonth({ year, value }); setDayFilter('todos') }} type="month" value={`${month.year}-${String(month.value).padStart(2, '0')}`}/></label>
          <label className="min-w-0 text-sm font-medium text-ink-950">Día<select className={inputClass} disabled={activeTab === 'pending'} onChange={(event) => setDayFilter(event.target.value)} value={dayFilter}><option value="todos">Todos los días</option>{appointmentDays.map((date) => <option key={date} value={date}>{formatDate(date)}</option>)}</select></label>
          <button className={buttonClassName({ variant: 'secondary', className: 'min-h-12 rounded-xl px-4' })} onClick={clearFilters} type="button">Limpiar filtros</button>
        </div>
      </div>
    </section>
    {state.kind === 'loading' ? <div className="admin-surface rounded-[20px] p-4 sm:p-5"><LoadingState label="Cargando citas médicas…" rows={5}/></div> : state.kind === 'error' ? <ErrorState description={state.message} onRetry={() => { void load() }}/> : <section aria-label="Gestión de citas médicas" className="admin-surface min-w-0 rounded-[20px] p-4 sm:p-5">
      <div aria-label="Vistas de citas médicas" className="medical-tabs" onKeyDown={moveTab} role="tablist">
        <button aria-controls="appointments-panel" aria-selected={activeTab === 'appointments'} className="medical-tab" id="appointments-tab" onClick={() => { setActiveTab('appointments'); setOpenMenuId(null) }} role="tab" tabIndex={activeTab === 'appointments' ? 0 : -1} type="button"><CalendarDays aria-hidden="true" size={16}/>Citas registradas <span className="medical-tab-count">{counts.por_atender + counts.completada + counts.cancelada}</span></button>
        <button aria-controls="pending-panel" aria-selected={activeTab === 'pending'} className="medical-tab" id="pending-tab" onClick={() => { setActiveTab('pending'); setOpenMenuId(null); setSelectedEntryId(null) }} role="tab" tabIndex={activeTab === 'pending' ? 0 : -1} type="button"><Inbox aria-hidden="true" size={16}/>Solicitudes pendientes <span className="medical-tab-count" data-attention={state.pending.length > 0}>{state.pending.length}</span></button>
      </div>
      {activeTab === 'appointments' ? <div aria-labelledby="appointments-tab" className="medical-appointment-tab-panel" id="appointments-panel" role="tabpanel"><section aria-label="Citas registradas" className="flex min-w-0 flex-col pt-4" role="region"><div className="flex shrink-0 flex-wrap items-end justify-between gap-2 pb-3"><div><p className="admin-kicker capitalize">{monthLabel}</p><h2 className="mt-1 text-lg font-semibold text-ink-950" id="appointments-title">{dayFilter === 'todos' ? viewTitle[statusFilter] : `${viewTitle[statusFilter]} del ${formatDate(dayFilter)}`}</h2></div><p className="admin-muted text-sm">Citas encontradas: {listing?.total ?? 0}</p></div>
        {appointments.length === 0 ? <EmptyState action={dayFilter !== 'todos' || patientSearch ? <button className={buttonClassName({ variant: 'secondary' })} onClick={resetViewFilters} type="button">Quitar filtros</button> : undefined} description={dayFilter === 'todos' ? 'No hay citas médicas que coincidan con los filtros seleccionados.' : `No hay citas médicas para el ${formatDate(dayFilter)} con los filtros seleccionados.`} icon={CalendarDays} title="Sin citas en esta vista"/> : <>
          <div aria-hidden="true" className="medical-row-head"><span>Horario</span><span>Paciente</span><span>Motivo</span><span>Estado</span><span/></div>
          <ul aria-label="Listado de citas" className="medical-list" data-appointment-list ref={appointmentList}>{appointments.map((entry) => {
            const isToday = entry.fecha?.slice(0, 10) === todayKey
            return <li className="medical-appointment-card medical-row" data-appointment-id={entry.id} data-selected={selectedEntryId === entry.id} data-agenda-tone={entryTone(entry)} key={entry.id}>
            <div className="medical-row-when"><p className="medical-row-time">{hours(entry) ?? 'Sin horario'}{isToday ? <span className="agenda-today-badge">Hoy</span> : null}</p><p className="medical-row-date">{entry.fecha ? formatDate(entry.fecha) : 'Fecha pendiente'}</p></div>
            <div className="medical-row-patient"><span aria-hidden="true" className="medical-avatar">{initialsOf(patientName(entry))}</span><div className="min-w-0"><p className="break-words text-sm font-bold text-ink-950">{patientName(entry)}</p>{entry.paciente?.codigo_paciente ? <span className="medical-code">Código: {entry.paciente.codigo_paciente}</span> : <span className="medical-code medical-code-reservation">Reserva</span>}</div></div>
            <p className={`medical-row-reason${entry.descripcion?.trim() ? '' : ' is-empty'}`}>{entry.descripcion?.trim() || 'Sin motivo registrado'}</p>
            <div className="medical-row-status">{entry.estado ? <StatusBadge tone={appointmentStatusTone(entry) ?? 'pending'}>{appointmentStatusLabel(entry)}</StatusBadge> : null}</div>
            <div className="medical-row-actions"><button aria-expanded={selectedEntryId === entry.id} className={buttonClassName({ variant: 'ghost', size: 'sm', className: 'medical-detail-button' })} data-detail-trigger onClick={(event) => { detailTrigger.current = event.currentTarget; setSelectedEntryId(entry.id); setOpenMenuId(null) }} type="button"><HeartPulse aria-hidden="true" size={15}/>Ver detalles</button>{entry.estado !== 'pendiente' || canDelete ? <div className="relative" data-card-menu><button aria-expanded={openMenuId === entry.id} aria-label={`Opciones de cita para ${entry.paciente?.nombres ?? entry.nombre_reserva ?? 'paciente'}`} className="admin-ghost grid size-10 place-items-center rounded-lg" data-menu-trigger onClick={(event) => { const button = event.currentTarget; const bottom = Math.min(button.closest('[data-appointment-list]')?.getBoundingClientRect().bottom ?? window.innerHeight, window.innerHeight); setMenuAbove(bottom - button.getBoundingClientRect().bottom < 115); setOpenMenuId((current) => current === entry.id ? null : entry.id) }} type="button"><MoreVertical aria-hidden="true" size={18}/></button>{openMenuId === entry.id ? <div className={`agenda-menu absolute right-0 z-20 min-w-44 rounded-xl border border-[color:var(--ds-border)] bg-white p-1 shadow-lg ${menuAbove ? 'bottom-full mb-1' : 'top-full mt-1'}`}>{entry.estado !== 'pendiente' ? <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-ink-950 hover:bg-clinic-50" onClick={(event) => { setOpenMenuId(null); openDialog({ kind: 'edit', entry }, event.currentTarget) }} type="button"><Pencil aria-hidden="true" className="text-clinic-600" size={15}/>Editar cita</button> : null}{canDelete ? <button className="admin-danger-ghost flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium" onClick={(event) => { setOpenMenuId(null); openDialog({ kind: 'delete', entry }, event.currentTarget) }} type="button"><Trash2 aria-hidden="true" size={15}/>Eliminar</button> : null}</div> : null}</div> : null}</div>
          </li>})}</ul>
          {listing && listing.last_page > 1 ? <Pagination className="mt-4" hasNext={listing.current_page < listing.last_page} hasPrevious={listing.current_page > 1} label="Páginas de citas médicas" lastPage={listing.last_page} onNext={() => setPage(listing.current_page + 1)} onPrevious={() => setPage(listing.current_page - 1)} page={listing.current_page} summary={`${(listing.current_page - 1) * listing.per_page + 1}–${(listing.current_page - 1) * listing.per_page + appointments.length} de ${listing.total}`}/> : null}</>}
      </section>{selectedEntry ? <AppointmentDetails busy={busy} clinicalAccess={canClinical} onArrival={(presente) => { setArrivalError(null); void saveArrival(selectedEntry, presente) }} receptionAccess={canReception} entry={selectedEntry} onAction={(kind, trigger) => openDialog({ kind, entry: selectedEntry }, trigger)} onClose={closeDetails}/> : null}</div> : <div aria-labelledby="pending-tab" className="medical-appointment-tab-panel" id="pending-panel" role="tabpanel"><section aria-labelledby="pending-requests-title" className="flex min-w-0 flex-col pt-4"><div className="flex shrink-0 flex-wrap items-end justify-between gap-2 pb-3"><div><p className="admin-kicker">Gestión de solicitudes</p><h2 className="mt-1 text-lg font-semibold text-ink-950" id="pending-requests-title">Solicitudes pendientes</h2></div><p className="admin-muted text-sm">Solicitudes encontradas: {pendingRequests.length}</p></div>
        {requestNotice ? <p className="admin-notice admin-notice-warning mb-3" role="status">{requestNotice}</p> : null}
        {pendingQuery.isError ? <ErrorState description={errorMessage(pendingQuery.error)} onRetry={() => { void pendingQuery.refetch() }}/> : pendingQuery.isPending ? <LoadingState label="Cargando solicitudes…" rows={3}/> : pendingRequests.length === 0 ? <EmptyState description={searchTerm ? 'No hay solicitudes para este paciente.' : 'No hay solicitudes de citas pendientes.'} icon={Inbox} title="Sin solicitudes pendientes"/> : <ul aria-label="Lista de solicitudes pendientes" className="medical-pending-list" ref={pendingList}>{pendingRequests.map((entry) => <li aria-current={entry.id === focusRequestId ? 'true' : undefined} className={`medical-pending${entry.id === focusRequestId ? ' is-highlighted' : ''}`} data-request-id={entry.id} key={entry.id}><div className="flex min-w-0 items-center gap-3"><span aria-hidden="true" className="medical-avatar">{initialsOf(patientName(entry))}</span><div className="min-w-0"><p className="break-words font-bold text-ink-950">{patientName(entry)}</p>{entry.paciente?.codigo_paciente ? <p className="admin-muted mt-0.5 text-sm">Código: {entry.paciente.codigo_paciente}</p> : null}</div></div><span className="medical-pending-tag"><Inbox aria-hidden="true" size={14}/>Por programar</span><button className={buttonClassName({ className: 'min-h-11 px-4' })} onClick={(event) => openDialog({ kind: 'program', entry }, event.currentTarget)} type="button"><CalendarClock aria-hidden="true" size={16}/>Programar</button></li>)}</ul>}
      </section></div>}
    </section>}
    {dialog ? <AccessibleDialog busy={busy} compact={dialog.kind === 'cancel' || dialog.kind === 'noShow' || dialog.kind === 'delete'} onClose={closeDialog} title={dialog.kind === 'clinical' ? 'Editar datos clínicos' : dialogTitles[dialog.kind]} titleId="appointment-dialog-title">{dialog.kind === 'clinical' ? <ClinicalDataForm busy={busy} entry={dialog.entry} error={actionError} key={dialog.entry.id} onCancel={closeDialog} onSave={saveClinical}/> : dialog.kind === 'attend' ? <AttendAppointmentForm entry={dialog.entry} busy={busy} error={actionError} key={dialog.entry.id} onCancel={closeDialog} onSave={(values) => save(undefined, values)}/> : <AppointmentDialogForm busy={busy} dialog={dialog} error={actionError} key={`${dialog.kind}-${dialog.entry.id}`} onCancel={closeDialog} onSave={save}/>}</AccessibleDialog> : null}
  </div>
}
