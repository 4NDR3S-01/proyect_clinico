import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getMedicalAppointments, getPendingRequests, programRequest, updateAgendaEntry } from '../agenda/agendaService'
import { mockListing } from '../../test/medicalListing'
import { AuthContext } from '../auth/authContext'
import type { UserRole } from '../auth/authService'
import { MedicalAppointmentsPage } from './MedicalAppointmentsPage'

// Etapa 7.1 · backend 3a383c2: la asistente gestiona citas (consultar, programar, editar y cancelar), sin acciones
// clínicas ni eliminación. El servidor sí devuelve diagnóstico y tratamiento en el listado (debilidad documentada en
// INTEGRACION_BACKEND.md); la interfaz no los muestra a la asistente.
vi.mock('../agenda/agendaService', () => ({ getAgendaMonth: vi.fn(), getMedicalAppointments: vi.fn(), getPendingRequests: vi.fn(), createMedicalAppointment: vi.fn(), createPersonalEntry: vi.fn(), programRequest: vi.fn(), updateAgendaEntry: vi.fn(), cancelAppointment: vi.fn(), completeAppointment: vi.fn(), deleteAgendaEntry: vi.fn(), registerClinicalData: vi.fn() }))

const medical = { id: 'medical-1', paciente_id: 'patient-1', fecha: '2026-10-05', hora_inicio: '10:00', hora_fin: '11:00', tipo: 'cita_medica' as const, descripcion: 'Control recibido', estado: 'programada' as const, diagnostico: 'Diagnóstico confidencial', tratamiento: 'Tratamiento confidencial', observacion: 'Observación confidencial', paciente: { codigo_paciente: '001', nombres: 'Paciente recibido' } }
const pending = { ...medical, id: 'request-1', fecha: null, hora_inicio: null, hora_fin: null, descripcion: null, estado: 'pendiente' as const, diagnostico: null, tratamiento: null, observacion: null }

beforeEach(() => { vi.resetAllMocks(); mockListing([medical]); vi.mocked(getPendingRequests).mockResolvedValue([pending]) })
afterEach(() => vi.useRealTimers())

function renderPage(role: UserRole, state?: unknown) {
  render(<AuthContext.Provider value={{ status: 'authenticated', user: { id: 'staff-1', name: 'Personal', username: 'personal', role, paciente_id: null, activo: true }, sessionError: null, login: async () => {}, logout: async () => {} }}>
    <MemoryRouter initialEntries={[{ pathname: '/citas-medicas', state }]}><MedicalAppointmentsPage/></MemoryRouter>
  </AuthContext.Provider>)
}
async function openOctober() {
  fireEvent.change(screen.getByLabelText('Mes'), { target: { value: '2026-10' } })
  await screen.findAllByRole('button', { name: 'Ver detalles' })
}

describe('Etapa 7.1 · Citas médicas para la asistente', () => {
  it('no muestra datos clínicos ni acciones clínicas o de eliminación', async () => {
    renderPage('asistente')
    await openOctober()
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalles' }))
    const details = await screen.findByRole('region', { name: 'Detalles de la cita' })
    expect(details).not.toHaveTextContent('Diagnóstico confidencial')
    expect(details).not.toHaveTextContent('Tratamiento confidencial')
    expect(details).not.toHaveTextContent('Observación confidencial')
    expect(within(details).queryByRole('button', { name: /datos clínicos|Completar/i })).toBeNull()
    expect(within(details).getByRole('button', { name: 'Cancelar cita' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Opciones de cita para Paciente recibido' }))
    expect(screen.getByRole('button', { name: 'Editar cita' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Eliminar' })).toBeNull()
  })

  it('puede reprogramar una cita dentro del horario de atención', async () => {
    vi.mocked(updateAgendaEntry).mockResolvedValue('Cita actualizada')
    renderPage('asistente')
    await openOctober()
    fireEvent.click(screen.getByRole('button', { name: 'Opciones de cita para Paciente recibido' }))
    fireEvent.click(screen.getByRole('button', { name: 'Editar cita' }))
    const dialog = screen.getByRole('dialog', { name: 'Editar cita médica' })
    vi.setSystemTime(new Date('2026-10-01T12:00:00Z'))
    fireEvent.change(within(dialog).getByLabelText('Hora de inicio'), { target: { value: '07:00' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar cambios' }))
    expect(await within(dialog).findByText('El horario de atención es de 08:00 a 18:00.')).toBeInTheDocument()
    expect(updateAgendaEntry).not.toHaveBeenCalled()
    fireEvent.change(within(dialog).getByLabelText('Hora de inicio'), { target: { value: '09:00' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(updateAgendaEntry).toHaveBeenCalledExactlyOnceWith('medical-1', { fecha: '2026-10-05', hora_inicio: '09:00', hora_fin: '11:00', descripcion: 'Control recibido' }))
  })

  it('al editar solo la descripción no envía el horario (no se le aplica el horario de atención)', async () => {
    vi.mocked(updateAgendaEntry).mockResolvedValue('Cita actualizada')
    renderPage('doctora')
    await openOctober()
    fireEvent.click(screen.getByRole('button', { name: 'Opciones de cita para Paciente recibido' }))
    fireEvent.click(screen.getByRole('button', { name: 'Editar cita' }))
    const dialog = screen.getByRole('dialog', { name: 'Editar cita médica' })
    fireEvent.change(within(dialog).getByLabelText('Descripción'), { target: { value: 'Nota nueva' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(updateAgendaEntry).toHaveBeenCalledExactlyOnceWith('medical-1', { descripcion: 'Nota nueva' }))
  })

  it('programar una solicitud fuera del horario solo advierte: el servidor no aplica la regla al programar', async () => {
    vi.mocked(programRequest).mockResolvedValue('Programada')
    renderPage('asistente', { solicitud: 'request-1' })
    const tab = await screen.findByRole('tab', { name: /Solicitudes pendientes/ })
    expect(tab).toHaveAttribute('aria-selected', 'true')
    const row = (await screen.findByRole('list', { name: 'Lista de solicitudes pendientes' })).querySelector('[data-request-id="request-1"]')!
    expect(row).toHaveAttribute('aria-current', 'true')
    fireEvent.click(within(row as HTMLElement).getByRole('button', { name: 'Programar' }))
    const dialog = await screen.findByRole('dialog', { name: 'Programar solicitud' })
    const today = new Date()
    const selectedDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-12`
    fireEvent.click(within(dialog).getByRole('button', { name: /Seleccionar 12 de/ }))
    fireEvent.change(within(dialog).getByLabelText('Hora de inicio'), { target: { value: '19:00' } })
    fireEvent.change(within(dialog).getByLabelText('Hora de fin'), { target: { value: '20:00' } })
    expect(dialog).toHaveTextContent('Fuera del horario de atención')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(programRequest).toHaveBeenCalledExactlyOnceWith('request-1', { fecha: selectedDate, hora_inicio: '19:00', hora_fin: '20:00' }))
  })

  it('avisa si la solicitud de la notificación ya no está pendiente, sin inventar su estado', async () => {
    renderPage('asistente', { solicitud: 'request-cancelada' })
    expect(await screen.findByText('La solicitud de la notificación ya no está pendiente: se programó o el paciente la canceló.')).toBeInTheDocument()
  })
})
