import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ActivitiesPage } from './activities/ActivitiesPage'
import { getActivityPage, getActivityTotal } from './activities/activityService'
import { AuthContext } from './auth/authContext'
import type { UserRole } from './auth/authService'
import { PatientRecordLink } from './patients/PatientRecordLink'
import { activityPage } from '../test/laravelPage'

// Etapa 5.4: accesos directos al expediente desde registros relacionados, sin duplicar componentes.
vi.mock('./activities/activityService', () => ({ getActivityPage: vi.fn(), getActivityTotal: vi.fn(), lookupPatientByCode: vi.fn(), createActivity: vi.fn(), updateActivity: vi.fn(), deleteActivity: vi.fn() }))
vi.mock('./patients/patientService', () => ({ getPatients: vi.fn() }))

const withPatient = { id: 'a1', paciente_id: 'p1', fecha: '2026-11-05', actividad: 'Profilaxis ficticia', precio: '25.00', agenda_id: null, paciente: { codigo_paciente: '007', nombres: 'Elena Ficticia Andrade' } }
const reservation = { id: 'a2', paciente_id: null, fecha: '2026-11-06', actividad: 'Valoración ficticia', precio: '10.00', agenda_id: 'c2', agenda: { id: 'c2', nombre_reserva: 'Reserva Ficticia' }, paciente: null }

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(getActivityPage).mockResolvedValue(activityPage([withPatient, reservation]))
  vi.mocked(getActivityTotal).mockResolvedValue({ periodo: 'mes', total: '35.00' })
})

describe('Etapa 5.4 · acceso al expediente desde registros relacionados', () => {
  it('enlaza al expediente solo cuando hay paciente registrado y hay router', () => {
    const { rerender } = render(<MemoryRouter><PatientRecordLink name="Paciente Ficticia" patientId="p 1"/></MemoryRouter>)
    expect(screen.getByRole('link', { name: 'Abrir expediente de Paciente Ficticia' })).toHaveAttribute('href', '/pacientes/p%201')
    rerender(<MemoryRouter><PatientRecordLink name="Reserva" patientId={null}/></MemoryRouter>)
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    rerender(<PatientRecordLink name="Sin router" patientId="p1"/>)
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it.each(['doctora', 'asistente'] as UserRole[])('Actividades ofrece el expediente del paciente a %s y no a una reserva sin registro', async (role) => {
    render(<AuthContext.Provider value={{ status: 'authenticated', user: { id: 'u', name: 'Personal', username: 'personal', role, paciente_id: null, activo: true }, sessionError: null, login: async () => {}, logout: async () => {} }}><MemoryRouter><ActivitiesPage/></MemoryRouter></AuthContext.Provider>)
    const link = await screen.findByRole('link', { name: 'Abrir expediente de Elena Ficticia Andrade' })
    expect(link).toHaveAttribute('href', '/pacientes/p1')
    const row = (await screen.findByText('Reserva Ficticia')).closest('article, li, tr, div')!
    expect(within(row as HTMLElement).queryByRole('link', { name: /Abrir expediente/ })).not.toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /Abrir expediente/ })).toHaveLength(1)
  })
})
