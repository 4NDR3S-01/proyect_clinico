import { describe, expect, it } from 'vitest'
import { canAgenda, canAccessArea, canReadClinicNotifications } from '../auth/roleAccess'
import { agendaUpdatePayload, slotChanged } from './agendaPayload'
import { clinicNow, isBookableDay, isWeekend, medicalSlotIssue } from './clinicHours'

// Etapa 7.1 · backend 3a383c2: reglas de HorarioDeAtencion (mismo orden y mensajes) y permisos por operación.
// Jueves 3 de diciembre de 2026, 10:30 en Guayaquil (UTC−5).
const now = new Date('2026-12-03T15:30:00Z')

describe('Etapa 7.1 · horario de atención', () => {
  it('usa la hora del consultorio (America/Guayaquil), no la del dispositivo', () => {
    expect(clinicNow(now)).toEqual({ date: '2026-12-03', time: '10:30' })
    // 02:00 UTC del 1 de enero sigue siendo 31 de diciembre en Guayaquil.
    expect(clinicNow(new Date('2027-01-01T02:00:00Z'))).toEqual({ date: '2026-12-31', time: '21:00' })
  })

  it('reproduce cada motivo de rechazo del servidor en su orden', () => {
    expect(medicalSlotIssue('2026-12-02', '09:00', '10:00', now)).toBe('No se pueden agendar citas en fechas pasadas.')
    expect(medicalSlotIssue('2027-01-04', '09:00', '10:00', now)).toBe('Solo se pueden agendar citas dentro del mes actual.')
    expect(medicalSlotIssue('2026-12-05', '09:00', '10:00', now)).toBe('Solo se pueden agendar citas de lunes a viernes.')
    expect(medicalSlotIssue('2026-12-06', '09:00', '10:00', now)).toBe('Solo se pueden agendar citas de lunes a viernes.')
    expect(medicalSlotIssue('2026-12-04', '07:30', '08:30', now)).toBe('El horario de atención es de 08:00 a 18:00.')
    expect(medicalSlotIssue('2026-12-04', '17:30', '18:30', now)).toBe('El horario de atención es de 08:00 a 18:00.')
    expect(medicalSlotIssue('2026-12-03', '10:30', '11:00', now)).toBe('La hora de inicio ya pasó.')
    expect(medicalSlotIssue('2026-12-03', '09:00', '10:00', now)).toBe('La hora de inicio ya pasó.')
  })

  it('admite los bordes válidos: 08:00–18:00, hoy más tarde y el último día del mes', () => {
    expect(medicalSlotIssue('2026-12-04', '08:00', '09:00', now)).toBeNull()
    expect(medicalSlotIssue('2026-12-04', '17:00', '18:00', now)).toBeNull()
    expect(medicalSlotIssue('2026-12-03', '10:31', '11:00', now)).toBeNull()
    expect(medicalSlotIssue('2026-12-31', '09:00', '10:00', now)).toBeNull()
    expect(medicalSlotIssue('', '09:00', '10:00', now)).toBeNull()
  })

  it('identifica fines de semana y días reservables', () => {
    expect(isWeekend('2026-12-05')).toBe(true)
    expect(isWeekend('2026-12-07')).toBe(false)
    expect(isBookableDay('2026-12-03', now)).toBe(true)
    expect(isBookableDay('2026-12-02', now)).toBe(false)
    expect(isBookableDay('2026-12-12', now)).toBe(false)
    expect(isBookableDay('2027-01-04', now)).toBe(false)
  })
})

describe('Etapa 7.1 · PUT /agenda/{id} solo envía el horario si cambia', () => {
  const entry = { fecha: '2026-10-05T00:00:00.000000Z', hora_inicio: '10:00:00', hora_fin: '11:00:00' }
  it('omite fecha y horas al editar solo la descripción (el servidor aplicaría el horario de atención por su mera presencia)', () => {
    expect(slotChanged(entry, { fecha: '2026-10-05', hora_inicio: '10:00', hora_fin: '11:00' })).toBe(false)
    expect(agendaUpdatePayload(entry, { fecha: '2026-10-05', hora_inicio: '10:00', hora_fin: '11:00', descripcion: 'Nota' })).toEqual({ descripcion: 'Nota' })
  })
  it('envía el horario completo cuando cambia cualquiera de sus partes', () => {
    expect(agendaUpdatePayload(entry, { fecha: '2026-10-05', hora_inicio: '10:00', hora_fin: '11:30', descripcion: null })).toEqual({ fecha: '2026-10-05', hora_inicio: '10:00', hora_fin: '11:30', descripcion: null })
    expect(slotChanged(entry, { fecha: '2026-10-06', hora_inicio: '10:00', hora_fin: '11:00' })).toBe(true)
  })
})

describe('Etapa 7.1 · permisos por operación de la agenda', () => {
  it('la asistente consulta, registra, programa, edita y cancela citas', () => {
    for (const action of ['consultar', 'crearCita', 'programarSolicitud', 'editarCita', 'cancelarCita'] as const) {
      expect(canAgenda('asistente', action)).toBe(true)
      expect(canAgenda('doctora', action)).toBe(true)
    }
    expect(canAccessArea('asistente', 'agenda')).toBe(true)
  })
  it('las acciones clínicas, los eventos personales y la eliminación siguen siendo solo de la doctora', () => {
    for (const action of ['eventoPersonal', 'editarEventoPersonal', 'verDatosClinicos', 'registrarDatosClinicos', 'completarCita', 'eliminar'] as const) {
      expect(canAgenda('asistente', action)).toBe(false)
      expect(canAgenda('doctora', action)).toBe(true)
    }
    for (const area of ['caja', 'reportes', 'configuracion'] as const) expect(canAccessArea('asistente', area)).toBe(false)
  })
  it('sin sesión o con el rol paciente no concede nada', () => {
    expect(canAgenda(undefined, 'consultar')).toBe(false)
    expect(canAgenda('paciente' as never, 'consultar')).toBe(false)
    expect(canReadClinicNotifications('doctora')).toBe(true)
    expect(canReadClinicNotifications('asistente')).toBe(true)
    expect(canReadClinicNotifications(undefined)).toBe(false)
  })
})
