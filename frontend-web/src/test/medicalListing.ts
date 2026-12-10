import { vi } from 'vitest'
import { getAgendaMonth, getMedicalAppointments, type AgendaEntry, type MedicalAppointmentsParams, type MedicalAppointmentsResult } from '../features/agenda/agendaService'

// Simula GET /agenda/citas-medicas en las pruebas: filtra por vista, día y búsqueda, ordena como el servidor,
// pagina de 20 en 20 y calcula los contadores. Requiere vi.mock('../agenda/agendaService') en la prueba.
const normalize = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('es-EC')
const viewEstado = { por_atender: 'programada', completada: 'completada', cancelada: 'cancelada' } as const

export function medicalListing(entries: AgendaEntry[], params: MedicalAppointmentsParams): MedicalAppointmentsResult {
  const term = params.buscar ? normalize(params.buscar) : ''
  const month = entries.filter((entry) => entry.tipo === 'cita_medica' && entry.fecha)
    .filter((entry) => !term || normalize(`${entry.paciente?.nombres ?? ''} ${entry.paciente?.codigo_paciente ?? ''} ${entry.nombre_reserva ?? ''}`).includes(term))
  const filtered = month.filter((entry) => !params.fecha || entry.fecha!.slice(0, 10) === params.fecha)
  const key = (entry: AgendaEntry) => `${entry.fecha} ${entry.hora_inicio ?? ''}`
  const rows = filtered.filter((entry) => entry.estado === viewEstado[params.vista])
    .sort((a, b) => params.vista === 'por_atender' ? key(a).localeCompare(key(b)) : key(b).localeCompare(key(a)))
  const page = params.page ?? 1
  const count = (estado: string) => filtered.filter((entry) => entry.estado === estado).length
  return {
    data: rows.slice((page - 1) * 20, page * 20),
    current_page: page, last_page: Math.max(1, Math.ceil(rows.length / 20)), per_page: 20, total: rows.length,
    conteos: { por_atender: count('programada'), completada: count('completada'), cancelada: count('cancelada') },
    dias: [...new Set(month.map((entry) => entry.fecha!.slice(0, 10)))].sort(),
  }
}

export const listingOf = (entries: AgendaEntry[]) => async (params: MedicalAppointmentsParams) => medicalListing(entries, params)

/** Las citas que devuelve el servidor en todas las consultas siguientes (listado paginado y mes completo). */
export function mockListing(entries: AgendaEntry[]) {
  vi.mocked(getAgendaMonth).mockResolvedValue(entries)
  return vi.mocked(getMedicalAppointments).mockImplementation(listingOf(entries))
}

/** Las citas que devuelve el servidor solo en la próxima consulta. */
export function mockListingOnce(entries: AgendaEntry[]) {
  return vi.mocked(getMedicalAppointments).mockImplementationOnce(listingOf(entries))
}
