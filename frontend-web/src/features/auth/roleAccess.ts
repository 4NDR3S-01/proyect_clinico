import type { UserRole } from './authService'

export type RestrictedArea = 'usuarios' | 'pacientes' | 'agenda' | 'actividades' | 'caja' | 'servicios' | 'configuracion' | 'reportes'

const allowedRoles: Record<RestrictedArea, readonly UserRole[]> = {
  usuarios: ['doctora'],
  pacientes: ['doctora', 'asistente'],
  agenda: ['doctora', 'asistente'], // Etapa 7.1 · backend 3a383c2: la asistente consulta y gestiona citas
  actividades: ['doctora', 'asistente'],
  caja: ['doctora'],
  servicios: ['doctora'],
  configuracion: ['doctora'],
  reportes: ['doctora'],
}

export function isStaffRole(role: UserRole | undefined): boolean {
  return role === 'doctora' || role === 'asistente'
}

export function canAccessArea(role: UserRole | undefined, area: RestrictedArea): boolean {
  return role !== undefined && allowedRoles[area].includes(role)
}

/**
 * Etapa 7.1 · acciones de Agenda según routes/api.php del backend 3a383c2 (una entrada por operación real).
 * La asistente consulta, registra, programa, reprograma y cancela citas médicas; los eventos personales,
 * los datos clínicos, completar (genera el ingreso en Caja) y eliminar siguen siendo exclusivos de la doctora.
 */
export type AgendaAction = 'consultar' | 'crearCita' | 'programarSolicitud' | 'editarCita' | 'cancelarCita' | 'recepcion' | 'eventoPersonal' | 'editarEventoPersonal' | 'verDatosClinicos' | 'registrarDatosClinicos' | 'completarCita' | 'eliminar'

const agendaActions: Record<AgendaAction, readonly UserRole[]> = {
  consultar: ['doctora', 'asistente'], // GET /agenda, GET /agenda/{id}
  crearCita: ['doctora', 'asistente'], // POST /agenda/cita-medica
  programarSolicitud: ['doctora', 'asistente'], // PUT /agenda/solicitud/{id}/programar
  editarCita: ['doctora', 'asistente'], // PUT /agenda/{id} sobre citas médicas
  cancelarCita: ['doctora', 'asistente'], // PUT /agenda/{id}/cancelar
  recepcion: ['doctora', 'asistente'], // PUT /agenda/{id}/llegada y /agenda/{id}/no-asistio
  eventoPersonal: ['doctora'], // POST /agenda/personal
  // Solo la doctora edita sus eventos personales. El backend lo exige desde la revisión QA de
  // diciembre 2026 (PUT /agenda/{id} responde 403 a la asistente sobre un evento personal; hallazgo H-1).
  editarEventoPersonal: ['doctora'],
  // Diagnóstico, tratamiento y observación: el listado los envía a ambos roles, pero el expediente ya los
  // reserva a la doctora (resumen e impresión); se mantiene la misma exposición mínima en la Agenda.
  verDatosClinicos: ['doctora'],
  registrarDatosClinicos: ['doctora'], // PUT /agenda/{id}/datos-clinicos
  completarCita: ['doctora'], // PUT /agenda/{id}/completar
  eliminar: ['doctora'], // DELETE /agenda/{id}
}

export function canAgenda(role: UserRole | undefined, action: AgendaAction): boolean {
  return role !== undefined && agendaActions[action].includes(role)
}

/** Notificaciones clínicas (GET /notificaciones y PUT /notificaciones/{id}/leida): doctora y asistente. */
export function canReadClinicNotifications(role: UserRole | undefined): boolean {
  return isStaffRole(role)
}
