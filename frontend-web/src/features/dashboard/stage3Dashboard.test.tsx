import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../auth/authContext'
import type { UserRole } from '../auth/authService'
import { getActivityPage, type Activity } from '../activities/activityService'
import { getAgendaMonth, getPendingRequests, type AgendaEntry } from '../agenda/agendaService'
import { getPatients } from '../patients/patientService'
import { getDashboardReport } from '../reports/reportService'
import { DashboardPage } from './DashboardPage'
import { activityPage } from '../../test/laravelPage'

vi.mock('../agenda/agendaService', () => ({ getAgendaMonth: vi.fn(), getPendingRequests: vi.fn() }))
vi.mock('../patients/patientService', () => ({ getPatients: vi.fn() }))
vi.mock('../reports/reportService', () => ({ getDashboardReport: vi.fn() }))
vi.mock('../activities/activityService', () => ({ getActivityPage: vi.fn() }))

const fixedNow = new Date(2026, 10, 25, 10, 15)
const day = '2026-11-25'
const entry = (id: string, hora: string, estado: AgendaEntry['estado'], nombre: string): AgendaEntry => ({
  id, paciente_id: null, fecha: day, hora_inicio: `${hora}:00`, hora_fin: null, tipo: 'cita_medica', descripcion: `Motivo ${id}`, estado,
  diagnostico: null, tratamiento: null, observacion: null, paciente: null, nombre_reserva: nombre,
})
const activity = (id: string, fecha: string, actividad: string, precio: string): Activity => ({ id, paciente_id: null, fecha, actividad, precio, paciente: { codigo_paciente: 'P-1', nombres: 'Paciente de prueba' } })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(fixedNow)
  vi.resetAllMocks()
  vi.mocked(getAgendaMonth).mockResolvedValue([])
  vi.mocked(getPendingRequests).mockResolvedValue([])
  vi.mocked(getPatients).mockResolvedValue({ data: [], current_page: 1, last_page: 1, per_page: 20, total: 0, next_page_url: null, prev_page_url: null })
  vi.mocked(getDashboardReport).mockResolvedValue({ pacientes: { total: 0 }, citas: { hoy: 0, solicitudes_pendientes: 0 }, mes_actual: { ingresos: '0.00', egresos: '0.00', saldo: '0.00' } })
  vi.mocked(getActivityPage).mockResolvedValue(activityPage([]))
})
afterEach(() => { vi.useRealTimers() })

function renderDashboard(role: UserRole) {
  render(<MemoryRouter><AuthContext.Provider value={{
    status: 'authenticated', user: { id: 'user-1', name: 'Personal', username: 'personal', role, paciente_id: null, activo: true },
    sessionError: null, login: async () => {}, logout: async () => {},
  }}><DashboardPage/></AuthContext.Provider></MemoryRouter>)
}

describe('Dashboard (Etapa 3)', () => {
  it('lists the five most recent real activities of the month, newest first, with their amounts', async () => {
    vi.mocked(getActivityPage).mockResolvedValue(activityPage([
      activity('a1', '2026-11-02', 'Valoración', '20.00'), activity('a2', '2026-11-25', 'Limpieza', '35.00'),
      activity('a3', '2026-11-10', 'Resina', '60.00'), activity('a4', '2026-11-12', 'Control', '15.00'),
      activity('a5', '2026-11-05', 'Radiografía', '18.00'), activity('a6', '2026-11-20', 'Extracción', '40.00'),
    ]))
    renderDashboard('doctora')
    const panel = screen.getByRole('region', { name: 'Actividades recientes' })
    const items = await within(panel).findAllByRole('listitem')
    expect(items.map((item) => item.querySelector('strong')?.textContent)).toEqual(['Limpieza', 'Extracción', 'Control', 'Resina', 'Radiografía'])
    expect(items[0]).toHaveTextContent('$35.00')
    expect(within(panel).getByRole('link', { name: /Ver actividades/ })).toHaveAttribute('href', '/actividades')
  })

  it('marks the next scheduled appointment of the day and counts the appointments', async () => {
    vi.mocked(getAgendaMonth).mockResolvedValue([entry('c1', '09:00', 'completada', 'Paciente temprano'), entry('c2', '11:00', 'programada', 'Paciente siguiente'), entry('c3', '15:00', 'programada', 'Paciente tarde')])
    renderDashboard('doctora')
    const agenda = screen.getByRole('region', { name: 'Agenda de hoy' })
    const rows = await within(agenda).findAllByRole('listitem')
    expect(within(agenda).getByText('3 citas')).toBeInTheDocument()
    expect(rows[1]).toHaveTextContent('Próxima')
    expect(rows[1]).toHaveClass('is-next')
    expect(rows[0]).not.toHaveTextContent('Próxima')
    expect(rows[2]).not.toHaveTextContent('Próxima')
  })

  // Etapa 7.1 · backend 3a383c2: la asistente ve la agenda de hoy y las solicitudes; Caja/saldo siguen reservados a la doctora.
  it('gives the assistant activities, today agenda and pending requests without cash information', async () => {
    renderDashboard('asistente')
    expect(await screen.findByText('Aún no hay actividades registradas este mes.')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Actividades recientes' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Agenda de hoy' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Solicitudes pendientes' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Saldo del mes' })).not.toBeInTheDocument()
    expect(getAgendaMonth).toHaveBeenCalled()
    expect(getDashboardReport).not.toHaveBeenCalled()
  })

  it('removes the decorative hero and keeps the metric label visible while loading', () => {
    vi.mocked(getDashboardReport).mockReturnValue(new Promise(() => {}))
    const { container } = render(<MemoryRouter><AuthContext.Provider value={{
      status: 'authenticated', user: { id: 'user-1', name: 'Personal', username: 'personal', role: 'doctora', paciente_id: null, activo: true },
      sessionError: null, login: async () => {}, logout: async () => {},
    }}><DashboardPage/></AuthContext.Provider></MemoryRouter>)
    expect(container.querySelector('.dashboard-hero')).toBeNull()
    expect(within(screen.getByRole('region', { name: 'Saldo del mes' })).getByText('Saldo del mes')).toBeInTheDocument()
  })
})
