import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getActivityPage } from '../activities/activityService'
import { getAgendaMonth, getPendingRequests, type AgendaEntry } from '../agenda/agendaService'
import { AuthContext } from '../auth/authContext'
import { getPatients } from '../patients/patientService'
import { getDashboardReport } from '../reports/reportService'
import { DashboardPage } from './DashboardPage'
import { activityPage } from '../../test/laravelPage'

// Etapa 5.4: desde «Agenda de hoy» se abre el expediente del paciente sin pasar por el buscador.
vi.mock('../agenda/agendaService', () => ({ getAgendaMonth: vi.fn(), getPendingRequests: vi.fn() }))
vi.mock('../patients/patientService', () => ({ getPatients: vi.fn() }))
vi.mock('../reports/reportService', () => ({ getDashboardReport: vi.fn() }))
vi.mock('../activities/activityService', () => ({ getActivityPage: vi.fn() }))

const now = new Date()
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
const base: AgendaEntry = { id: 'c1', paciente_id: 'patient-1', fecha: today, hora_inicio: '10:00:00', hora_fin: '10:30:00', tipo: 'cita_medica', descripcion: 'Control ficticio', estado: 'programada', diagnostico: null, tratamiento: null, observacion: null, paciente: { codigo_paciente: 'P-1', nombres: 'Paciente Ficticia Hoy' } }
const reservation: AgendaEntry = { ...base, id: 'c2', paciente_id: null, paciente: null, nombre_reserva: 'Reserva Ficticia Hoy', hora_inicio: '11:00:00', hora_fin: '11:30:00' }

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(getAgendaMonth).mockResolvedValue([base, reservation])
  vi.mocked(getPendingRequests).mockResolvedValue([])
  vi.mocked(getPatients).mockResolvedValue({ data: [], current_page: 1, last_page: 1, per_page: 20, total: 0, next_page_url: null, prev_page_url: null })
  vi.mocked(getDashboardReport).mockResolvedValue({ pacientes: { total: 0 }, citas: { hoy: 2, solicitudes_pendientes: 0 }, mes_actual: { ingresos: '0.00', egresos: '0.00', saldo: '0.00' } })
  vi.mocked(getActivityPage).mockResolvedValue(activityPage([]))
})

describe('Etapa 5.4 · Dashboard', () => {
  it('cada cita de hoy con paciente registrado enlaza a su expediente; la reserva sin registro no', async () => {
    render(<MemoryRouter><AuthContext.Provider value={{ status: 'authenticated', user: { id: 'd', name: 'Doctora', username: 'doctora', role: 'doctora', paciente_id: null, activo: true }, sessionError: null, login: async () => {}, logout: async () => {} }}><DashboardPage/></AuthContext.Provider></MemoryRouter>)
    const panel = await screen.findByRole('region', { name: 'Agenda de hoy' })
    const link = await within(panel).findByRole('link', { name: 'Abrir expediente de Paciente Ficticia Hoy' })
    expect(link).toHaveAttribute('href', '/pacientes/patient-1')
    expect(within(panel).queryByRole('link', { name: /Abrir expediente de Reserva Ficticia Hoy/ })).not.toBeInTheDocument()
  })
})
