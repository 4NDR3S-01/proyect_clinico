import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { AuthContext } from '../auth/authContext'
import { getMedicalAppointments, getPendingRequests, markNoShow, registerArrival } from '../agenda/agendaService'
import { mockListing } from '../../test/medicalListing'
import { getActiveServices } from '../catalog/catalogService'
import { MedicalAppointmentsPage } from './MedicalAppointmentsPage'

vi.mock('../catalog/catalogService', () => ({ getActiveServices: vi.fn() }))
vi.mock('../agenda/agendaService', () => ({ getAgendaMonth: vi.fn(), getMedicalAppointments: vi.fn(), getPendingRequests: vi.fn(), createMedicalAppointment: vi.fn(), createPersonalEntry: vi.fn(), programRequest: vi.fn(), updateAgendaEntry: vi.fn(), attendAppointment: vi.fn(), cancelAppointment: vi.fn(), completeAppointment: vi.fn(), deleteAgendaEntry: vi.fn(), registerClinicalData: vi.fn(), registerArrival: vi.fn(), markNoShow: vi.fn(), searchAgendaPatients: vi.fn(), getAppointmentSummary: vi.fn() }))

const now = new Date()
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
const appointment = { id: 'cita-1', paciente_id: 'patient-1', fecha: today, hora_inicio: '00:00', hora_fin: '00:30', tipo: 'cita_medica' as const, descripcion: 'Control', estado: 'programada' as const, diagnostico: null, tratamiento: null, observacion: null, paciente: { codigo_paciente: '001', nombres: 'Paciente de hoy' }, llegada_en: null, no_asistio: false }

function renderAs(role: 'doctora' | 'asistente') {
  render(<AuthContext.Provider value={{ status: 'authenticated', user: { id: 'staff-1', name: 'Personal', username: role, role, paciente_id: null, activo: true }, sessionError: null, login: async () => {}, logout: async () => {} }}><MemoryRouter initialEntries={[{ pathname: '/citas-medicas', state: { cita: { id: appointment.id, fecha: today } } }]}><MedicalAppointmentsPage/></MemoryRouter></AuthContext.Provider>)
  return screen.findByRole('region', { name: 'Detalles de la cita' })
}

beforeEach(() => {
  vi.resetAllMocks()
  mockListing([appointment])
  vi.mocked(getPendingRequests).mockResolvedValue([])
  vi.mocked(getActiveServices).mockResolvedValue([])
})

describe('Recepción de citas', () => {
  it('lets the assistant register the arrival without offering clinical attention', async () => {
    vi.mocked(registerArrival).mockResolvedValue('Llegada del paciente registrada.')
    const panel = await renderAs('asistente')
    expect(within(panel).queryByRole('button', { name: 'Atender cita' })).not.toBeInTheDocument()
    mockListing([{ ...appointment, llegada_en: new Date().toISOString() }])
    fireEvent.click(within(panel).getByRole('button', { name: 'Paciente llegó' }))
    await waitFor(() => expect(registerArrival).toHaveBeenCalledWith('cita-1', true))
    expect(await within(panel).findByText(/está en espera/)).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Deshacer llegada' })).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'No asistió' })).not.toBeInTheDocument()
  })

  it('shows the waiting patient to the doctor with the attention as primary action', async () => {
    mockListing([{ ...appointment, llegada_en: new Date().toISOString() }])
    const panel = await renderAs('doctora')
    expect(within(panel).getByText('En espera')).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Atender cita' })).toBeInTheDocument()
  })

  it('closes a started appointment as a no-show after confirming', async () => {
    vi.mocked(markNoShow).mockResolvedValue('Cita cerrada por inasistencia del paciente.')
    const panel = await renderAs('asistente')
    fireEvent.click(within(panel).getByRole('button', { name: 'No asistió' }))
    const dialog = await screen.findByRole('dialog', { name: 'Registrar inasistencia' })
    mockListing([{ ...appointment, estado: 'cancelada', no_asistio: true }])
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar' }))
    await waitFor(() => expect(markNoShow).toHaveBeenCalledWith('cita-1'))
    expect(await screen.findByText('Cita cerrada por inasistencia del paciente.')).toBeInTheDocument()
    // La cita cerrada sale de «Por atender» y queda en «Canceladas» con su marca de inasistencia.
    fireEvent.click(await screen.findByRole('button', { name: 'Canceladas 1' }))
    expect((await screen.findAllByText('No asistió')).length).toBeGreaterThan(0)
  })

  it('does not offer a no-show before the appointment starts', async () => {
    mockListing([{ ...appointment, hora_inicio: '23:59', hora_fin: '23:59' }])
    const panel = await renderAs('asistente')
    expect(within(panel).getByRole('button', { name: 'Paciente llegó' })).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'No asistió' })).not.toBeInTheDocument()
  })
})
