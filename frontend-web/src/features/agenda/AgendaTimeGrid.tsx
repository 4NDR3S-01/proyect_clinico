import { AlertTriangle, CalendarCheck2, CalendarClock, CalendarPlus, CalendarX2, Clock3, Coffee, ExternalLink, Hourglass, Pencil, RefreshCw, Stethoscope, Trash2 } from 'lucide-react'
import type { CSSProperties, MouseEvent } from 'react'
import { Link } from 'react-router-dom'
import { buttonClassName } from '../../components/ui/buttonStyles'
import { formatDate } from '../../utils/displayFormat'
import { durationMinutes, entryTone, formatDuration, timeRange, weekdayOf } from './agendaDisplay'
import { formatMinutes, layoutDay, splitByTime, visibleRange } from './agendaPeriod'
import type { AgendaEntry } from './agendaService'
import { appointmentLinkState } from './appointmentLink'
import { appointmentStatusLabels, appointmentStatusTones } from './appointmentStatus'
import type { DayStatus } from './useAgendaRange'
import { CLOSING_TIME, OPENING_TIME, isWeekend } from './clinicHours'

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
const OPEN_MINUTES = toMinutes(OPENING_TIME)
const CLOSE_MINUTES = toMinutes(CLOSING_TIME)

const HOUR_PX = 60
/** Icono por estado: la forma, además del color, identifica el estado incluso en bloques pequeños. */
const toneIcons = { scheduled: CalendarClock, completed: CalendarCheck2, cancelled: CalendarX2, pending: Hourglass, personal: Coffee } as const
const typeLabel = (entry: AgendaEntry) => entry.tipo === 'personal' ? 'Actividad personal' : 'Cita médica'
/** Nombre visible del registro: paciente o reserva para citas; descripción para actividades personales. */
const entryTitle = (entry: AgendaEntry) => entry.tipo === 'personal'
  ? entry.descripcion || 'Actividad personal'
  : entry.paciente?.nombres ?? entry.nombre_reserva ?? entry.descripcion ?? 'Cita médica'
const statusText = (entry: AgendaEntry) => entry.tipo === 'personal' ? 'Bloqueo de horario' : entry.estado ? appointmentStatusLabels[entry.estado] : 'Sin estado'

type GridProps = {
  view: 'week' | 'day'
  days: string[]
  entries: AgendaEntry[]
  status: Record<string, DayStatus>
  todayKey: string
  nowMinutes: number
  canSchedule: boolean
  onOpenEntry: (entry: AgendaEntry, trigger: HTMLButtonElement) => void
  onSchedule: (date: string, trigger: HTMLButtonElement) => void
  onRetry: () => void
}

/** Vista semanal o diaria por franjas horarias, construida solo con registros consultados. */
export function AgendaTimeGrid({ view, days, entries, status, todayKey, nowMinutes, canSchedule, onOpenEntry, onSchedule, onRetry }: GridProps) {
  const byDay = new Map(days.map((day) => [day, entries.filter((entry) => entry.fecha?.slice(0, 10) === day)]))
  const readyEntries = days.filter((day) => status[day] === 'ready').flatMap((day) => byDay.get(day) ?? [])
  const todayVisible = days.includes(todayKey) && status[todayKey] === 'ready'
  const range = visibleRange(readyEntries, todayVisible ? nowMinutes : null)
  const untimed = days.map((day) => splitByTime(byDay.get(day) ?? []).untimed)
  const hasUntimed = untimed.some((list) => list.length)
  const failed = days.filter((day) => status[day] === 'error')
  const allReady = days.every((day) => status[day] === 'ready')
  const style = { '--agenda-days': days.length, '--agenda-hour': `${HOUR_PX}px` } as CSSProperties
  const hours = range ? Array.from({ length: (range.end - range.start) / 60 }, (_, index) => range.start + index * 60) : []
  const open = (entry: AgendaEntry) => (event: MouseEvent<HTMLButtonElement>) => onOpenEntry(entry, event.currentTarget)
  const scopeName = view === 'week' ? 'semana' : 'día'

  return <div className="agenda-timegrid" data-view={view} style={style}>
    {failed.length ? <p className="admin-notice admin-notice-error agenda-timegrid-alert" role="alert"><AlertTriangle aria-hidden="true" className="shrink-0" size={16}/><span>No fue posible consultar {failed.length === days.length ? `los registros de este ${scopeName}` : `${failed.length} ${failed.length === 1 ? 'día' : 'días'} de esta semana`}. Esos horarios no se muestran como libres.</span><button className="dashboard-retry" onClick={onRetry} type="button"><RefreshCw aria-hidden="true" size={13}/>Reintentar</button></p> : null}
    <p className="agenda-timegrid-legend"><span aria-hidden="true" className="agenda-offhours-swatch"/>Fondo rayado: fuera del horario de atención de citas médicas (lunes a viernes, {OPENING_TIME}–{CLOSING_TIME}).</p>
    <div aria-label={view === 'week' ? 'Horario de la semana' : 'Horario del día'} className="agenda-timegrid-scroll" role="region" tabIndex={0}>
      <div className="agenda-timegrid-inner">
        <div className="agenda-timegrid-head">
          <span aria-hidden="true" className="agenda-timegrid-corner"/>
          {days.map((day) => {
            const count = (byDay.get(day) ?? []).length
            const isToday = day === todayKey
            const weekday = weekdayOf(day)
            return <div className="agenda-timegrid-day" data-today={isToday} key={day}>
              <div className="min-w-0"><p className="agenda-timegrid-weekday">{view === 'week' ? weekday.slice(0, 3) : weekday}</p><p className="agenda-timegrid-date"><span className="agenda-timegrid-number">{Number(day.slice(8, 10))}</span>{isToday ? <span className="agenda-today-badge">Hoy</span> : null}</p>{isWeekend(day) ? <p className="agenda-timegrid-closed">Sin atención</p> : null}<p className="agenda-timegrid-count">{status[day] === 'ready' ? `${count} ${count === 1 ? 'registro' : 'registros'}` : status[day] === 'error' ? 'Sin consultar' : 'Consultando…'}</p></div>
              {canSchedule ? <button aria-label={`Agendar el ${weekday} ${formatDate(day)}`} className="agenda-timegrid-add" onClick={(event) => onSchedule(day, event.currentTarget)} type="button"><CalendarPlus aria-hidden="true" size={16}/></button> : null}
            </div>
          })}
        </div>
        {hasUntimed ? <div className="agenda-timegrid-untimed">
          <span className="agenda-timegrid-gutter-label">Sin horario</span>
          {days.map((day, index) => <ul aria-label={`Registros sin horario completo del ${weekdayOf(day)} ${formatDate(day)}`} className="agenda-timegrid-untimed-list" key={day}>{untimed[index].map((entry) => <li key={entry.id}><button className="agenda-event agenda-event-flat" data-agenda-tone={entryTone(entry)} onClick={open(entry)} type="button"><span className="agenda-event-title">{entryTitle(entry)}</span><span className="agenda-event-meta"><AlertTriangle aria-hidden="true" size={12}/>Horario incompleto · {statusText(entry)}</span></button></li>)}</ul>)}
        </div> : null}
        {range ? <div className="agenda-timegrid-body" style={{ height: `${hours.length * HOUR_PX}px` }}>
          <div aria-hidden="true" className="agenda-timegrid-gutter">{hours.map((hour) => <span key={hour} style={{ top: `${((hour - range.start) / 60) * HOUR_PX}px` }}>{formatMinutes(hour)}</span>)}</div>
          {days.map((day) => {
            const dayStatus = status[day]
            const placed = dayStatus === 'ready' ? layoutDay(byDay.get(day) ?? []) : []
            const nowVisible = day === todayKey && dayStatus === 'ready' && nowMinutes >= range.start && nowMinutes <= range.end
            // Etapa 7.1 · fuera del horario de atención (backend: lun–vie 08:00–18:00): fondo rayado e informativo.
            const closed = isWeekend(day)
            return <div className="agenda-timegrid-column" data-closed={closed} data-status={dayStatus} data-today={day === todayKey} key={day}>
              {closed ? <div aria-hidden="true" className="agenda-offhours" style={{ top: 0, bottom: 0 }}/> : <>{range.start < OPEN_MINUTES ? <div aria-hidden="true" className="agenda-offhours" style={{ top: 0, height: `${((Math.min(OPEN_MINUTES, range.end) - range.start) / 60) * HOUR_PX}px` }}/> : null}{range.end > CLOSE_MINUTES ? <div aria-hidden="true" className="agenda-offhours" style={{ top: `${((Math.max(CLOSE_MINUTES, range.start) - range.start) / 60) * HOUR_PX}px`, bottom: 0 }}/> : null}</>}
              {dayStatus === 'error' ? <p className="agenda-timegrid-unavailable"><AlertTriangle aria-hidden="true" size={14}/>No consultado</p> : dayStatus === 'loading' ? <p className="agenda-timegrid-unavailable"><span aria-hidden="true" className="admin-spinner"/>Consultando…</p> : null}
              {placed.length ? <ol aria-label={`Registros con horario del ${weekdayOf(day)} ${formatDate(day)}`} className="agenda-timegrid-events">{placed.map(({ entry, start, end, lane, lanes }) => {
                const height = Math.max(((end - start) / 60) * HOUR_PX, 24)
                const compact = height < 46
                const tone = entryTone(entry)
                const ToneIcon = toneIcons[tone]
                // Semana: en bloques pequeños prima el nombre; la hora está en el eje y en el detalle.
                const showTime = view === 'day' || !compact
                const showMeta = view === 'day' ? true : height >= 72
                return <li key={entry.id} style={{ top: `${((start - range.start) / 60) * HOUR_PX}px`, height: `${height}px`, left: `calc(${(lane / lanes) * 100}% + 2px)`, width: `calc(${100 / lanes}% - 4px)` }}>
                  <button aria-label={`${timeRange(entry)}, ${typeLabel(entry)}, ${statusText(entry)}: ${entryTitle(entry)}. Ver detalle`} className="agenda-event" data-agenda-tone={tone} data-compact={compact} onClick={open(entry)} type="button">
                    {showTime ? <span className="agenda-event-time">{timeRange(entry)}</span> : null}
                    <span className="agenda-event-title">{showMeta ? null : <ToneIcon aria-hidden="true" className="agenda-event-icon" size={12}/>}{entryTitle(entry)}</span>
                    {showMeta ? <span className="agenda-event-meta"><ToneIcon aria-hidden="true" size={12}/>{statusText(entry)}</span> : null}
                  </button>
                </li>
              })}</ol> : null}
              {nowVisible ? <div aria-hidden="true" className="agenda-now" style={{ top: `${((nowMinutes - range.start) / 60) * HOUR_PX}px` }}><span>{formatMinutes(nowMinutes)}</span></div> : null}
            </div>
          })}
        </div> : allReady ? <div className="agenda-timegrid-empty"><Clock3 aria-hidden="true" size={18}/><p>{hasUntimed ? `Ningún registro de este ${scopeName} tiene un horario completo.` : `No hay registros agendados en este ${scopeName}.`}{canSchedule ? ' Usa «+» en un día para agendar.' : ''}</p></div>
          // Sin franja que dibujar y con días pendientes o fallidos: estado por día, sin inventar horarios.
          : <div className="agenda-timegrid-body agenda-timegrid-statusrow">
            <span aria-hidden="true" className="agenda-timegrid-gutter"/>
            {days.map((day) => <div className="agenda-timegrid-column" data-status={status[day]} data-today={day === todayKey} key={day}>
              {status[day] === 'error' ? <p className="agenda-timegrid-unavailable"><AlertTriangle aria-hidden="true" size={14}/>No consultado</p> : status[day] === 'loading' ? <p className="agenda-timegrid-unavailable"><span aria-hidden="true" className="admin-spinner"/>Consultando…</p> : <p className="agenda-timegrid-free">Sin registros</p>}
            </div>)}
          </div>}
      </div>
    </div>
    <ul aria-label="Leyenda de estados" className="agenda-timegrid-legend">{([['scheduled', 'Programada'], ['completed', 'Completada'], ['cancelled', 'Cancelada'], ['pending', 'Pendiente'], ['personal', 'Bloqueo personal']] as const).map(([tone, label]) => <li data-agenda-tone={tone} key={tone}>{label}</li>)}</ul>
  </div>
}

/** Detalle de un registro de agenda con accesos a sus acciones existentes. */
export function AgendaEntryDetail({ entry, canEdit, canDelete, canAttend = false, onEdit, onDelete }: { entry: AgendaEntry; canEdit: boolean; canDelete: boolean; canAttend?: boolean; onEdit: () => void; onDelete: () => void }) {
  const minutes = durationMinutes(entry.hora_inicio, entry.hora_fin)
  const Icon = entry.tipo === 'personal' ? Coffee : Stethoscope
  return <div className="agenda-tones">
    <div className="agenda-context mb-4" data-agenda-tone={entryTone(entry)}><span className="agenda-context-icon"><Icon aria-hidden="true" size={18}/></span><div className="min-w-0"><p className="agenda-context-label">{typeLabel(entry)}</p><p className="break-words text-sm font-semibold text-ink-950">{entryTitle(entry)}</p></div>{entry.estado ? <span className={`admin-pill admin-pill-dot admin-pill-${appointmentStatusTones[entry.estado]} ml-auto shrink-0`}>{appointmentStatusLabels[entry.estado]}</span> : null}</div>
    <dl className="agenda-detail-list">
      <div><dt>Fecha</dt><dd>{entry.fecha ? <><span className="capitalize">{weekdayOf(entry.fecha)}</span>, {formatDate(entry.fecha)}</> : 'No registrada'}</dd></div>
      <div><dt>Horario</dt><dd>{entry.hora_inicio && entry.hora_fin ? `${timeRange(entry)}${minutes ? ` · ${formatDuration(minutes)}` : ''}` : 'Horario incompleto'}</dd></div>
      {entry.tipo === 'cita_medica' ? <div><dt>Paciente</dt><dd>{entry.paciente ? <>{entry.paciente.nombres} <span className="agenda-entry-code">· {entry.paciente.codigo_paciente}</span></> : entry.nombre_reserva ? `${entry.nombre_reserva} · Reserva sin registro` : 'No registrado'}</dd></div> : null}
      <div><dt>Descripción</dt><dd>{entry.descripcion || 'Sin descripción'}</dd></div>
    </dl>
    <div className="agenda-form-actions mt-5">
      {entry.tipo === 'cita_medica' ? <Link className={buttonClassName({ className: 'min-h-11 px-4' })} state={appointmentLinkState(entry)} to="/citas-medicas"><Stethoscope aria-hidden="true" size={16}/>{canAttend && entry.estado === 'programada' ? 'Atender cita' : 'Ver cita'}</Link> : null}
      {entry.tipo === 'cita_medica' && entry.paciente_id ? <Link className={buttonClassName({ variant: 'secondary', className: 'min-h-11 px-4' })} to={`/pacientes/${encodeURIComponent(entry.paciente_id)}`}><ExternalLink aria-hidden="true" size={16}/>Abrir expediente</Link> : null}
      {canEdit ? <button className={buttonClassName({ variant: 'secondary', className: 'min-h-11 px-4' })} onClick={onEdit} type="button"><Pencil aria-hidden="true" size={16}/>Editar</button> : null}{canDelete ? <button className={buttonClassName({ variant: 'danger', className: 'min-h-11 px-4' })} onClick={onDelete} type="button"><Trash2 aria-hidden="true" size={16}/>Eliminar</button> : null}
    </div>
  </div>
}
