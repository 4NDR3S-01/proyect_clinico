import type { AgendaEntry } from './agendaService'

/** Vistas de la Agenda. La mensual es la original; semana y día muestran franjas horarias. */
export type AgendaView = 'month' | 'week' | 'day'

const two = (value: number) => String(value).padStart(2, '0')
const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/

/** Fecha local `YYYY-MM-DD` (calendario del navegador, como el resto de la Agenda). */
export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
}

/** Interpreta `YYYY-MM-DD` como fecha local a mediodía (evita saltos por cambios de horario). */
export function parseDateKey(key: string): Date | null {
  const match = DATE_KEY.exec(key)
  if (!match) return null
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12)
  return toDateKey(date) === key ? date : null
}

export function addDays(key: string, amount: number): string {
  const date = parseDateKey(key)
  if (!date) return key
  date.setDate(date.getDate() + amount)
  return toDateKey(date)
}

/** Lunes de la semana de `key` (la Agenda empieza las semanas en lunes). */
export function weekStart(key: string): string {
  const date = parseDateKey(key)
  if (!date) return key
  return addDays(key, -((date.getDay() + 6) % 7))
}

/** Días visibles de una vista de franjas horarias. */
export function periodDays(view: Exclude<AgendaView, 'month'>, anchor: string): string[] {
  if (view === 'day') return [anchor]
  const start = weekStart(anchor)
  return Array.from({ length: 7 }, (_, index) => addDays(start, index))
}

/** Meses distintos (en orden) que abarcan los días: 1 o 2 en una semana, incluso entre años. */
export function monthsOf(days: string[]): { year: number; month: number }[] {
  const seen = new Map<string, { year: number; month: number }>()
  for (const day of days) {
    const key = day.slice(0, 7)
    if (!seen.has(key)) seen.set(key, { year: Number(day.slice(0, 4)), month: Number(day.slice(5, 7)) })
  }
  return [...seen.values()]
}

/** Minutos desde medianoche de `HH:MM[:SS]`; null si falta o no es válida. */
export function minutesOf(time?: string | null): number | null {
  const match = /^(\d{2}):(\d{2})/.exec(time ?? '')
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  return hours <= 24 && minutes < 60 ? hours * 60 + minutes : null
}

export type PlacedEntry = { entry: AgendaEntry; start: number; end: number; lane: number; lanes: number }

/** Separa los registros con horario válido de los que tienen información incompleta. */
export function splitByTime(entries: AgendaEntry[]): { timed: AgendaEntry[]; untimed: AgendaEntry[] } {
  const timed: AgendaEntry[] = []
  const untimed: AgendaEntry[] = []
  for (const entry of entries) {
    const start = minutesOf(entry.hora_inicio)
    const end = minutesOf(entry.hora_fin)
    if (start !== null && end !== null && end > start) timed.push(entry)
    else untimed.push(entry)
  }
  return { timed, untimed }
}

/**
 * Coloca los registros de un día en carriles: los que se solapan (p. ej. una cita cancelada y la que ocupó
 * su horario) se muestran lado a lado, nunca uno encima de otro.
 */
export function layoutDay(entries: AgendaEntry[]): PlacedEntry[] {
  const items = splitByTime(entries).timed
    .map((entry) => ({ entry, start: minutesOf(entry.hora_inicio)!, end: minutesOf(entry.hora_fin)! }))
    .sort((a, b) => a.start - b.start || b.end - a.end || a.entry.id.localeCompare(b.entry.id))
  const placed: PlacedEntry[] = []
  let cluster: PlacedEntry[] = []
  let laneEnds: number[] = []
  let clusterEnd = -1
  const closeCluster = () => {
    for (const item of cluster) item.lanes = laneEnds.length
    cluster = []
    laneEnds = []
  }
  for (const item of items) {
    if (item.start >= clusterEnd) closeCluster()
    let lane = laneEnds.findIndex((end) => end <= item.start)
    if (lane === -1) { lane = laneEnds.length; laneEnds.push(item.end) } else laneEnds[lane] = item.end
    const placedItem = { ...item, lane, lanes: 1 }
    cluster.push(placedItem)
    placed.push(placedItem)
    clusterEnd = Math.max(clusterEnd, item.end)
  }
  closeCluster()
  return placed
}

/**
 * Franja visible, alineada a horas completas. Se deriva solo de los registros consultados (y de la hora actual
 * si hoy está a la vista): no representa un horario laboral ni disponibilidad.
 */
export function visibleRange(entries: AgendaEntry[], nowMinutes: number | null, minimumSpan = 180): { start: number; end: number } | null {
  const { timed } = splitByTime(entries)
  const points = timed.flatMap((entry) => [minutesOf(entry.hora_inicio)!, minutesOf(entry.hora_fin)!])
  if (!points.length) return null
  if (nowMinutes !== null) points.push(nowMinutes)
  let start = Math.floor(Math.min(...points) / 60) * 60
  let end = Math.ceil(Math.max(...points) / 60) * 60
  if (end === start) end += 60
  if (end - start < minimumSpan) {
    end = Math.min(24 * 60, start + minimumSpan)
    start = Math.max(0, end - minimumSpan)
  }
  return { start, end }
}

const shortDay = new Intl.DateTimeFormat('es-EC', { day: 'numeric', month: 'short' })
const shortDayYear = new Intl.DateTimeFormat('es-EC', { day: 'numeric', month: 'short', year: 'numeric' })
const longDay = new Intl.DateTimeFormat('es-EC', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

/** Rótulo del período: «29 dic 2025 – 4 ene 2026» o «lunes, 1 de diciembre de 2026». */
export function periodLabel(days: string[]): string {
  const first = parseDateKey(days[0])
  const last = parseDateKey(days.at(-1)!)
  if (!first || !last) return ''
  if (days.length === 1) return longDay.format(first)
  const clean = (text: string) => text.replace(/\./g, '')
  return first.getFullYear() === last.getFullYear()
    ? `${clean(shortDay.format(first))} – ${clean(shortDayYear.format(last))}`
    : `${clean(shortDayYear.format(first))} – ${clean(shortDayYear.format(last))}`
}

export const formatMinutes = (value: number) => `${two(Math.floor(value / 60))}:${two(value % 60)}`
