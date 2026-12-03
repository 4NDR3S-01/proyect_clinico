import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../auth/authContext'
import type { UserRole } from '../auth/authService'
import { getPatients } from '../patients/patientService'
import { ActivitiesPage } from './ActivitiesPage'
import { activityInitials } from './activityDisplay'
import { createActivity, getActivityPage, getActivityTotal, lookupPatientByCode } from './activityService'
import { activityPage } from '../../test/laravelPage'

vi.mock('./activityService', () => ({ getActivityPage: vi.fn(), getActivityTotal: vi.fn(), lookupPatientByCode: vi.fn(), createActivity: vi.fn(), updateActivity: vi.fn(), deleteActivity: vi.fn() }))
vi.mock('../patients/patientService', () => ({ getPatients: vi.fn() }))

const record = { id: 'a1', paciente_id: 'p1', fecha: '2026-11-05', actividad: 'Profilaxis ficticia', precio: '25.00', agenda_id: 'cita-1', paciente: { codigo_paciente: '007', nombres: 'Elena Ficticia Andrade' } }
const page = (patients: { id: string; codigo_paciente: string; nombres: string; cedula: string }[]) => ({ data: patients.map((patient) => ({ ...patient, telefono: null, direccion: null, fecha_nacimiento: null })), current_page: 1, last_page: 1, per_page: 20, total: patients.length }) as never
function renderPage(role: UserRole = 'doctora') {
  render(<AuthContext.Provider value={{ status: 'authenticated', user: { id: 'u', name: 'Personal', username: 'personal', role, paciente_id: null, activo: true }, sessionError: null, login: async () => {}, logout: async () => {} }}><MemoryRouter><ActivitiesPage/></MemoryRouter></AuthContext.Provider>)
}
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(getActivityPage).mockResolvedValue(activityPage([record]))
  vi.mocked(getActivityTotal).mockResolvedValue({ periodo: 'mes', total: '80.00' })
})

describe('Etapa 4.4 · selector de pacientes por nombre o cédula', () => {
  it('busca con el listado autorizado, confirma el código real y registra con el mismo contrato', async () => {
    vi.mocked(getPatients).mockResolvedValue(page([{ id: 'p2', codigo_paciente: '012', nombres: 'Tomás Cierre Ficticio', cedula: '0999042042' }]))
    vi.mocked(lookupPatientByCode).mockResolvedValue({ codigo_paciente: '012', nombres: 'Tomás Cierre Ficticio' })
    vi.mocked(createActivity).mockResolvedValue('Actividad registrada correctamente.')
    renderPage()
    await screen.findByText('Profilaxis ficticia')
    fireEvent.click(screen.getByRole('button', { name: 'Registrar actividad' }))
    const dialog = screen.getByRole('dialog', { name: 'Registrar actividad' })
    const picker = within(dialog).getByRole('combobox', { name: 'Buscar por nombre o cédula' })
    fireEvent.change(picker, { target: { value: 'Tomás' } })
    const option = await within(dialog).findByRole('option', { name: /Tomás Cierre Ficticio/ })
    expect(getPatients).toHaveBeenCalledWith({ buscar: 'Tomás' }, expect.any(AbortSignal))
    expect(option).toHaveTextContent('C.I. 0999042042 · Código 012')
    fireEvent.mouseDown(option)
    expect(await within(dialog).findByText('Paciente confirmado')).toBeInTheDocument()
    expect(lookupPatientByCode).toHaveBeenCalledWith('012')
    expect(within(dialog).getByLabelText('Código de paciente')).toHaveValue('012')
    fireEvent.change(within(dialog).getByLabelText('Actividad'), { target: { value: 'Control ficticio' } })
    fireEvent.change(within(dialog).getByLabelText('Precio (USD)'), { target: { value: '15' } })
    fireEvent.change(within(dialog).getByLabelText('Fecha'), { target: { value: '2026-11-30' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Registrar actividad' }))
    await waitFor(() => expect(createActivity).toHaveBeenCalledWith({ codigo_paciente: '012', fecha: '2026-11-30', actividad: 'Control ficticio', precio: 15 }))
  })

  it('no consulta con menos de dos caracteres y permite elegir con el teclado', async () => {
    vi.mocked(getPatients).mockResolvedValue(page([
      { id: 'p3', codigo_paciente: '021', nombres: 'Lorena Prueba', cedula: '0910000021' },
      { id: 'p4', codigo_paciente: '022', nombres: 'Lorenzo Ensayo', cedula: '0910000022' },
    ]))
    vi.mocked(lookupPatientByCode).mockResolvedValue({ codigo_paciente: '022', nombres: 'Lorenzo Ensayo' })
    renderPage()
    await screen.findByText('Profilaxis ficticia')
    fireEvent.click(screen.getByRole('button', { name: 'Registrar actividad' }))
    const dialog = screen.getByRole('dialog')
    const picker = within(dialog).getByRole('combobox', { name: 'Buscar por nombre o cédula' })
    fireEvent.change(picker, { target: { value: 'L' } })
    await new Promise((done) => setTimeout(done, 320))
    expect(getPatients).not.toHaveBeenCalled()
    fireEvent.change(picker, { target: { value: 'Lor' } })
    await within(dialog).findAllByRole('option')
    fireEvent.keyDown(picker, { key: 'ArrowDown' })
    expect(within(dialog).getAllByRole('option')[1]).toHaveAttribute('aria-selected', 'true')
    fireEvent.keyDown(picker, { key: 'Enter' })
    await waitFor(() => expect(lookupPatientByCode).toHaveBeenCalledWith('022'))
    expect(await within(dialog).findByText('Paciente confirmado')).toBeInTheDocument()
  })
})

describe('Etapa 4.4 · listado', () => {
  it('tras una caída de conexión, cualquier «Reintentar» recupera el total y el listado', async () => {
    vi.mocked(getActivityPage).mockRejectedValueOnce(new Error('network')).mockResolvedValue(activityPage([record]))
    vi.mocked(getActivityTotal).mockRejectedValueOnce(new Error('network')).mockResolvedValue({ periodo: 'mes', total: '80.00' })
    renderPage()
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Reintentar' })).toHaveLength(2))
    fireEvent.click(screen.getAllByRole('button', { name: 'Reintentar' })[0])
    expect(await screen.findByRole('region', { name: 'Lista de actividades' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument())
    expect(getActivityPage).toHaveBeenCalledTimes(2)
    expect(getActivityTotal).toHaveBeenCalledTimes(2)
  })

  it('identifica al paciente con iniciales y diferencia las actividades vinculadas a cita', async () => {
    vi.mocked(getActivityPage).mockResolvedValue(activityPage([record, { ...record, id: 'a2', agenda_id: null, actividad: 'Valoración ficticia' }]))
    renderPage('asistente')
    const list = await screen.findByRole('region', { name: 'Lista de actividades' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('EF')
    expect(within(rows[0]).getByText('Vinculada a cita')).toBeInTheDocument()
    expect(within(rows[1]).getByText('Sin cita vinculada')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Opciones de actividad/ })).not.toBeInTheDocument()
    expect(activityInitials({ ...record, paciente: null, agenda: null })).toBe('—')
  })

  it('el aviso de éxito se puede cerrar', async () => {
    vi.mocked(lookupPatientByCode).mockResolvedValue(record.paciente)
    vi.mocked(createActivity).mockResolvedValue('Actividad registrada correctamente.')
    renderPage()
    await screen.findByText('Profilaxis ficticia')
    fireEvent.click(screen.getByRole('button', { name: 'Registrar actividad' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Código de paciente'), { target: { value: '007' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Buscar paciente' }))
    await within(dialog).findByText('Paciente confirmado')
    fireEvent.change(within(dialog).getByLabelText('Actividad'), { target: { value: 'Control' } })
    fireEvent.change(within(dialog).getByLabelText('Precio (USD)'), { target: { value: '10' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Registrar actividad' }))
    expect(await screen.findByText('Actividad registrada correctamente.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }))
    expect(screen.queryByText('Actividad registrada correctamente.')).not.toBeInTheDocument()
  })
})

describe('Etapa 4.4 · estilos', () => {
  it('activities.css solo declara reglas del módulo', () => {
    const css = readFileSync(resolve('src/features/activities/activities.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '')
    const selectors = [...css.matchAll(/(^|})\s*([^@{}][^{}]*?)\s*\{/g)].map((match) => match[2].trim()).filter((selector) => !selector.startsWith('@'))
    expect(selectors.length).toBeGreaterThan(40)
    for (const rule of selectors) for (const part of rule.split(/,(?![^(]*\))/)) expect(part.trim()).toMatch(/^(\.activities-|\.activity-|\.admin-dialog-layer:has\(\[data-activities-dialog)/)
  })
})
