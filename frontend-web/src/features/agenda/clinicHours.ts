// Etapa 7.1 · horario de atención del backend 3a383c2 (app/Rules/HorarioDeAtencion.php). El backend es la autoridad:
// estas comprobaciones solo anticipan sus mensajes (mismo orden y texto) para no enviar solicitudes que rechazará.
// Se aplican a citas médicas al registrarlas (POST /agenda/cita-medica) y al cambiar su horario (PUT /agenda/{id});
// el backend NO las aplica al programar solicitudes ni a los eventos personales.

/** Zona horaria del consultorio (APP_TIMEZONE de backend-api/.env.example). No se usa la zona del dispositivo. */
export const CLINIC_TIME_ZONE = 'America/Guayaquil'
export const OPENING_TIME = '08:00'
export const CLOSING_TIME = '18:00'
export const CLINIC_HOURS_TEXT = `Lunes a viernes, de ${OPENING_TIME} a ${CLOSING_TIME}, desde hoy hasta el fin del mes en curso.`

const clinicClock = new Intl.DateTimeFormat('en-CA', { timeZone: CLINIC_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

/** Fecha (AAAA-MM-DD) y hora (HH:MM) actuales en la zona del consultorio, a partir del reloj del dispositivo. */
export function clinicNow(now: Date = new Date()): { date: string; time: string } {
  const parts = Object.fromEntries(clinicClock.formatToParts(now).map((part) => [part.type, part.value]))
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour === '24' ? '00' : parts.hour}:${parts.minute}` }
}

const weekdayOf = (dateKey: string) => new Date(`${dateKey}T12:00:00Z`).getUTCDay()
const lastDayOfMonth = (dateKey: string) => {
  const [year, month] = dateKey.split('-').map(Number)
  return `${dateKey.slice(0, 7)}-${String(new Date(Date.UTC(year!, month!, 0)).getUTCDate()).padStart(2, '0')}`
}

export const isWeekend = (dateKey: string) => [0, 6].includes(weekdayOf(dateKey))

/** Día que admite citas médicas nuevas: laborable, no pasado y dentro del mes en curso (en la zona del consultorio). */
export function isBookableDay(dateKey: string, now: Date = new Date()): boolean {
  const today = clinicNow(now).date
  return dateKey >= today && dateKey <= lastDayOfMonth(today) && !isWeekend(dateKey)
}

/** Mismo resultado que HorarioDeAtencion::verificar: el primer motivo de rechazo o null. */
export function medicalSlotIssue(fecha: string, horaInicio: string, horaFin: string, now: Date = new Date()): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return null
  const { date: today, time } = clinicNow(now)
  const start = horaInicio.slice(0, 5)
  const end = horaFin.slice(0, 5)
  if (fecha < today) return 'No se pueden agendar citas en fechas pasadas.'
  if (fecha > lastDayOfMonth(today)) return 'Solo se pueden agendar citas dentro del mes actual.'
  if (isWeekend(fecha)) return 'Solo se pueden agendar citas de lunes a viernes.'
  if ((start !== '' && start < OPENING_TIME) || (end !== '' && end > CLOSING_TIME)) return `El horario de atención es de ${OPENING_TIME} a ${CLOSING_TIME}.`
  if (fecha === today && start !== '' && start <= time) return 'La hora de inicio ya pasó.'
  return null
}
