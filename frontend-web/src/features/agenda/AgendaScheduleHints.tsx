import { AlertTriangle, CalendarClock, Clock3, RefreshCw } from 'lucide-react'
import { durationMinutes, entryTone, formatDuration, timeRange } from './agendaDisplay'
import type { DaySchedule } from './useDaySchedule'
import { CLINIC_HOURS_TEXT } from './clinicHours'

/** Duración del rango y aviso preventivo de cruce. Es informativo: la disponibilidad la confirma siempre el backend. */
export function ScheduleHint({ start, end, schedule }: { start: string; end: string; schedule: DaySchedule }) {
  if (!start || !end) return null
  const minutes = durationMinutes(start, end)
  if (minutes === null) return <p className="agenda-hint agenda-hint-warning col-span-full"><AlertTriangle aria-hidden="true" size={15}/>La hora final debe ser posterior a la inicial.</p>
  const overlap = schedule.status === 'ready' ? schedule.slots.find((entry) => entry.hora_inicio && entry.hora_fin && entry.hora_inicio.slice(0, 5) < end && start < entry.hora_fin.slice(0, 5)) : undefined
  const unchecked = schedule.status === 'not-loaded' || schedule.status === 'unavailable' || schedule.status === 'loading'
  return <p className={`agenda-hint col-span-full${overlap ? ' agenda-hint-warning' : ''}`}>{overlap ? <AlertTriangle aria-hidden="true" size={15}/> : <Clock3 aria-hidden="true" size={15}/>}Duración: {formatDuration(minutes)}{overlap ? ` · Se cruza con un registro de ${timeRange(overlap)}. El sistema confirmará la disponibilidad al guardar.` : unchecked ? ' · Disponibilidad sin comprobar en pantalla; el sistema la validará al guardar.' : ''}</p>
}

/** Registros que ocupan horario en el día elegido. No afirma que el día está libre si no hay datos válidos. */
export function BusySlots({ schedule }: { schedule: DaySchedule }) {
  if (schedule.status === 'idle') return null
  return <div className="agenda-busy">
    <p className="agenda-busy-title"><CalendarClock aria-hidden="true" size={15}/>Horarios ocupados este día</p>
    {schedule.status === 'loading' ? <p className="admin-muted mt-1 text-xs">Consultando los horarios ocupados…</p>
      : schedule.status === 'not-loaded' || schedule.status === 'unavailable' ? <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1"><p className="agenda-busy-warning text-xs"><AlertTriangle aria-hidden="true" size={13}/>{schedule.status === 'unavailable' ? 'No fue posible consultar los horarios de este día.' : 'Los horarios de ese mes aún no están cargados.'}</p><button className="agenda-busy-action" onClick={schedule.request} type="button"><RefreshCw aria-hidden="true" size={13}/>{schedule.status === 'unavailable' ? 'Reintentar consulta' : 'Consultar horarios de este día'}</button></div>
        : schedule.slots.length ? <ul aria-label="Horarios ocupados este día" className="agenda-busy-list">{schedule.slots.map((entry) => <li data-agenda-tone={entryTone(entry)} key={entry.id}><span className="agenda-busy-time">{timeRange(entry)}</span> · {entry.tipo === 'personal' ? 'Actividad personal' : 'Cita médica'}</li>)}</ul>
          : <p className="admin-muted mt-1 text-xs">Sin registros para este día: todo el horario está libre.</p>}
  </div>
}

/** Etapa 7.1 · horario de atención que valida el backend para las citas médicas (informativo; el servidor decide). */
export function ClinicHoursHint({ advisory }: { advisory?: string | null }) {
  return <p className={`agenda-hint col-span-full${advisory ? ' agenda-hint-warning' : ''}`}><CalendarClock aria-hidden="true" size={15}/>{advisory ? `${advisory} ` : ''}Horario de atención: {CLINIC_HOURS_TEXT}</p>
}
