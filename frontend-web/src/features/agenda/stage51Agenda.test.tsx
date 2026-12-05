import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../auth/authContext'
import type { UserRole } from '../auth/authService'
import { AgendaPage } from './AgendaPage'
import { layoutDay, monthsOf, periodDays, periodLabel, splitByTime, visibleRange, weekStart } from './agendaPeriod'
import { createPersonalEntry, getAgendaMonth, type AgendaEntry } from './agendaService'
import { setClinicalViewState } from '../../services/clinicalViewState'

// Etapa 5.1: vistas semanal y diaria por franjas horarias con el endpoint mensual existente.
vi.mock('./agendaService', () => ({ getAgendaMonth: vi.fn(), searchAgendaPatients: vi.fn(), getAppointmentSummary: vi.fn(), getPendingRequests: vi.fn(), createMedicalAppointment: vi.fn(), createPersonalEntry: vi.fn(), updateAgendaEntry: vi.fn(), deleteAgendaEntry: vi.fn() }))

const base: AgendaEntry = { id: 'x', nombre_reserva: null, paciente_id: 'patient-1', fecha: '2026-12-30', hora_inicio: '09:00:00', hora_fin: '09:30:00', tipo: 'cita_medica', descripcion: null, estado: 'programada', diagnostico: null, tratamiento: null, observacion: null, paciente: { codigo_paciente: '001', nombres: 'Paciente Ficticia' } }
const scheduled = { ...base, id: 'dec-scheduled' }
const completed = { ...base, id: 'dec-completed', fecha: '2026-12-28', hora_inicio: '11:00:00', hora_fin: '11:45:00', estado: 'completada' as const, paciente: { codigo_paciente: '002', nombres: 'Paciente Completada' } }
const cancelled = { ...base, id: 'dec-cancelled', fecha: '2026-12-31', hora_inicio: '09:00:00', hora_fin: '09:40:00', estado: 'cancelada' as const, paciente: { codigo_paciente: '003', nombres: 'Paciente Cancelada' } }
const block = { ...base, id: 'dec-block', fecha: '2026-12-30', hora_inicio: '12:00:00', hora_fin: '13:00:00', tipo: 'personal' as const, estado: null, paciente_id: null, paciente: null, descripcion: 'Bloqueo ficticio' }
const incomplete = { ...base, id: 'dec-incomplete', fecha: '2026-12-29', hora_inicio: '10:00:00', hora_fin: null, paciente: { codigo_paciente: '004', nombres: 'Paciente Sin Hora' } }
const january = { ...base, id: 'jan-1', fecha: '2027-01-02', hora_inicio: '10:00:00', hora_fin: '10:30:00', paciente: { codigo_paciente: '005', nombres: 'Paciente Enero' } }
const outside = { ...base, id: 'dec-outside', fecha: '2026-12-10', paciente: { codigo_paciente: '006', nombres: 'Paciente Fuera' } }

function byMonth(dec: AgendaEntry[], jan: AgendaEntry[] | Error) {
  vi.mocked(getAgendaMonth).mockImplementation(async (mes, anio) => {
    if (mes === 12 && anio === 2026) return dec
    if (mes === 1 && anio === 2027) { if (jan instanceof Error) throw jan; return jan }
    return []
  })
}

function renderAgenda(role: UserRole = 'doctora') {
  return render(<AuthContext.Provider value={{ status: 'authenticated', user: { id: 'staff-1', name: 'Personal', username: 'personal', role, paciente_id: null, activo: true }, sessionError: null, login: async () => {}, logout: async () => {} }}><MemoryRouter initialEntries={['/agenda']}><AgendaPage/></MemoryRouter></AuthContext.Provider>)
}
const chooseView = (label: 'Día' | 'Semana' | 'Mes') => fireEvent.click(within(screen.getByRole('group', { name: 'Vista de la agenda' })).getByRole('button', { name: label }))

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 30, 10, 15))
})
afterEach(() => { vi.useRealTimers() })

describe('Etapa 5.1 · períodos y franjas', () => {
  it('calcula semanas que cruzan meses y años sin desfase', () => {
    expect(weekStart('2026-12-31')).toBe('2026-12-28')
    expect(weekStart('2027-01-03')).toBe('2026-12-28')
    expect(periodDays('week', '2026-12-30')).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'])
    expect(monthsOf(periodDays('week', '2026-12-30'))).toEqual([{ year: 2026, month: 12 }, { year: 2027, month: 1 }])
    expect(monthsOf(periodDays('week', '2026-12-16'))).toEqual([{ year: 2026, month: 12 }])
    expect(periodDays('week', '2028-02-29')[0]).toBe('2028-02-28')
    expect(periodLabel(periodDays('week', '2026-12-30'))).toBe('28 dic 2026 – 3 ene 2027')
  })

  it('separa horarios incompletos, coloca solapamientos en carriles y no inventa una franja sin registros', () => {
    const overlap = { ...scheduled, id: 'overlap', hora_inicio: '09:15:00', hora_fin: '10:00:00' }
    expect(splitByTime([scheduled, incomplete]).untimed.map((entry) => entry.id)).toEqual(['dec-incomplete'])
    const placed = layoutDay([scheduled, overlap, block])
    expect(placed.find((item) => item.entry.id === 'dec-scheduled')).toMatchObject({ lane: 0, lanes: 2 })
    expect(placed.find((item) => item.entry.id === 'overlap')).toMatchObject({ lane: 1, lanes: 2 })
    expect(placed.find((item) => item.entry.id === 'dec-block')).toMatchObject({ lane: 0, lanes: 1 })
    expect(visibleRange([], 600)).toBeNull()
    expect(visibleRange([incomplete], 600)).toBeNull()
    expect(visibleRange([scheduled], null)).toEqual({ start: 540, end: 720 })
    expect(visibleRange([scheduled], 17 * 60 + 5)).toEqual({ start: 540, end: 1080 })
  })
})

describe('Etapa 5.1 · Agenda semanal y diaria', () => {
  it('consulta una sola vez cada mes de una semana entre dos años y no duplica registros repetidos', async () => {
    // El mismo registro llega en ambas respuestas: debe mostrarse una sola vez.
    byMonth([scheduled, completed, cancelled, block, incomplete, outside], [january, { ...scheduled }])
    renderAgenda()
    chooseView('Semana')
    const grid = await screen.findByRole('region', { name: 'Horario de la semana' })
    await waitFor(() => expect(within(grid).getAllByRole('button', { name: /Ver detalle/ })).toHaveLength(5))
    expect(screen.getAllByText('28 dic 2026 – 3 ene 2027').length).toBeGreaterThan(0)
    expect(vi.mocked(getAgendaMonth).mock.calls.filter(([mes, anio]) => mes === 12 && anio === 2026)).toHaveLength(1)
    expect(vi.mocked(getAgendaMonth).mock.calls.filter(([mes, anio]) => mes === 1 && anio === 2027)).toHaveLength(1)
    expect(within(grid).getAllByRole('button', { name: /Paciente Ficticia/ })).toHaveLength(1)
    expect(within(grid).queryByText('Paciente Fuera')).not.toBeInTheDocument()
    expect(within(grid).getByRole('button', { name: /Programada: Paciente Ficticia/ })).toBeInTheDocument()
    expect(within(grid).getByRole('button', { name: /Completada: Paciente Completada/ })).toBeInTheDocument()
    expect(within(grid).getByRole('button', { name: /Cancelada: Paciente Cancelada/ })).toHaveAttribute('data-agenda-tone', 'cancelled')
    expect(within(grid).getByRole('button', { name: /Bloqueo de horario: Bloqueo ficticio/ })).toBeInTheDocument()
    const untimed = within(grid).getByRole('list', { name: /Registros sin horario completo del martes/ })
    expect(within(untimed).getByText('Paciente Sin Hora')).toBeInTheDocument()
    expect(within(untimed).getByText(/Horario incompleto/)).toBeInTheDocument()
    expect(grid.querySelector('[data-today="true"] .agenda-now')).not.toBeNull()
    expect(grid.querySelectorAll('.agenda-now')).toHaveLength(1)
  })

  it('no presenta como libres los días cuyo mes no se pudo consultar y permite reintentar', async () => {
    byMonth([scheduled], new Error('sin conexión'))
    renderAgenda()
    chooseView('Semana')
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('No fue posible consultar 3 días de esta semana. Esos horarios no se muestran como libres.')
    const grid = screen.getByRole('region', { name: 'Horario de la semana' })
    expect(within(grid).getAllByText('Sin consultar')).toHaveLength(3)
    expect(within(grid).getAllByText('No consultado')).toHaveLength(3)
    expect(grid.querySelectorAll('[data-status="error"]')).toHaveLength(3)
    expect(within(grid).getByRole('button', { name: /Paciente Ficticia/ })).toBeInTheDocument()
    byMonth([scheduled], [january])
    fireEvent.click(within(alert).getByRole('button', { name: 'Reintentar' }))
    await waitFor(() => expect(within(grid).getByRole('button', { name: /Paciente Enero/ })).toBeInTheDocument())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('sin registros en los días consultados y con días fallidos muestra el estado de cada día, nunca una espera infinita', async () => {
    byMonth([], new Error('sin conexión'))
    renderAgenda()
    chooseView('Semana')
    await screen.findByRole('alert')
    const grid = screen.getByRole('region', { name: 'Horario de la semana' })
    await waitFor(() => expect(within(grid).getAllByText('Sin registros')).toHaveLength(4))
    expect(within(grid).getAllByText('No consultado')).toHaveLength(3)
    expect(within(grid).queryByText(/Consultando/)).not.toBeInTheDocument()
    expect(within(grid).queryByText(/No hay registros agendados/)).not.toBeInTheDocument()
  })

  it('navega por días, abre el detalle con el teclado, devuelve el foco y reutiliza el formulario de edición', async () => {
    byMonth([scheduled, block], [])
    renderAgenda()
    chooseView('Día')
    const grid = await screen.findByRole('region', { name: 'Horario del día' })
    const appointment = await within(grid).findByRole('button', { name: /Paciente Ficticia/ })
    appointment.focus()
    fireEvent.click(appointment)
    const dialog = await screen.findByRole('dialog', { name: 'Detalle del registro' })
    expect(within(dialog).getByRole('link', { name: 'Abrir expediente' })).toHaveAttribute('href', '/pacientes/patient-1')
    expect(dialog).toHaveTextContent('09:00–09:30 · 30 min')
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(document.activeElement).toBe(appointment)
    fireEvent.click(appointment)
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Detalle del registro' })).getByRole('button', { name: 'Editar' }))
    expect(await screen.findByRole('form', { name: 'Editar registro de agenda' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Día siguiente' }))
    fireEvent.click(screen.getByRole('button', { name: 'Día siguiente' }))
    fireEvent.click(screen.getByRole('button', { name: 'Día siguiente' }))
    await waitFor(() => expect(screen.getAllByText('sábado, 2 de enero de 2027').length).toBeGreaterThan(0))
    expect(vi.mocked(getAgendaMonth)).toHaveBeenCalledWith(1, 2027, expect.anything())
    fireEvent.click(screen.getByRole('button', { name: 'Hoy' }))
    await waitFor(() => expect(screen.getAllByText('miércoles, 30 de diciembre de 2026').length).toBeGreaterThan(0))
  })

  it('conserva la vista y el período al salir y volver, y el «+» abre el formulario existente con ese día', async () => {
    byMonth([scheduled], [])
    const first = renderAgenda()
    chooseView('Semana')
    fireEvent.click(screen.getByRole('button', { name: 'Semana siguiente' }))
    await waitFor(() => expect(screen.getAllByText('4 ene – 10 ene 2027').length).toBeGreaterThan(0))
    first.unmount()
    renderAgenda()
    expect(within(screen.getByRole('group', { name: 'Vista de la agenda' })).getByRole('button', { name: 'Semana' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getAllByText('4 ene – 10 ene 2027').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'Esta semana' }))
    const add = await screen.findByRole('button', { name: /Agendar el jueves 31 de diciembre de 2026/ })
    fireEvent.click(add)
    const form = await screen.findByRole('form', { name: 'Agendar cita médica' })
    expect(form).toHaveTextContent('31 de diciembre de 2026')
  })

  // Etapa 7.1 · backend 3a383c2: la asistente agenda («+») y edita citas médicas, pero no elimina registros.
  it('la vista mensual original sigue disponible; la asistente agenda y edita citas pero no elimina', async () => {
    byMonth([scheduled], [])
    renderAgenda('asistente')
    chooseView('Semana')
    const grid = await screen.findByRole('region', { name: 'Horario de la semana' })
    expect(within(grid).getAllByRole('button', { name: /Agendar el/ }).length).toBeGreaterThan(0)
    fireEvent.click(await within(grid).findByRole('button', { name: /Paciente Ficticia/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Detalle del registro' })
    expect(within(dialog).getByRole('button', { name: 'Editar' })).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Eliminar' })).not.toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    chooseView('Mes')
    expect(await screen.findByRole('region', { name: 'Registros agendados' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Horario de la semana' })).not.toBeInTheDocument()
  })

  it('actualiza el indicador de hora actual cada minuto', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    vi.setSystemTime(new Date(2026, 11, 30, 10, 15))
    byMonth([scheduled], [])
    renderAgenda()
    chooseView('Día')
    const grid = await screen.findByRole('region', { name: 'Horario del día' })
    await within(grid).findByRole('button', { name: /Paciente Ficticia/ })
    expect(grid.querySelector('.agenda-now')).toHaveTextContent('10:15')
    act(() => { vi.advanceTimersByTime(60_000) })
    expect(grid.querySelector('.agenda-now')).toHaveTextContent('10:16')
  })

  it('5.4 · abre el formulario existente con el paciente elegido desde el expediente y lo usa una sola vez', async () => {
    byMonth([], [])
    setClinicalViewState('agenda.prefillPatient', { id: 'patient-9', codigo_paciente: '009', nombres: 'Paciente Desde Expediente', registrado: true })
    render(<AuthContext.Provider value={{ status: 'authenticated', user: { id: 'staff-1', name: 'Doctora', username: 'doctora', role: 'doctora', paciente_id: null, activo: true }, sessionError: null, login: async () => {}, logout: async () => {} }}><MemoryRouter initialEntries={[{ pathname: '/agenda', state: { dashboardAction: 'programar-cita' } }]}><AgendaPage/></MemoryRouter></AuthContext.Provider>)
    const form = await screen.findByRole('form', { name: 'Agendar cita médica' })
    expect(within(form).getByRole('status')).toHaveTextContent('Paciente seleccionado: Paciente Desde Expediente · Código: 009')
    fireEvent.click(within(form).getByRole('button', { name: 'Cancelar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Programar cita' }))
    expect(within(await screen.findByRole('form', { name: 'Agendar cita médica' })).queryByText(/Paciente Desde Expediente/)).not.toBeInTheDocument()
  })

  it('tras guardar en una semana entre dos meses refresca ambos meses y muestra el registro nuevo', async () => {
    byMonth([scheduled], [])
    renderAgenda()
    chooseView('Semana')
    fireEvent.click(await screen.findByRole('button', { name: /Agendar el sábado 2 de enero de 2027/ }))
    fireEvent.click(within(await screen.findByRole('form', { name: 'Agendar cita médica' })).getByRole('button', { name: 'Actividad personal' }))
    const form = screen.getByRole('form', { name: 'Agendar actividad personal' })
    fireEvent.change(within(form).getByLabelText('Hora de inicio'), { target: { value: '06:10' } })
    fireEvent.change(within(form).getByLabelText('Hora de fin'), { target: { value: '06:40' } })
    fireEvent.change(within(form).getByLabelText('Descripción'), { target: { value: 'Bloqueo nuevo de enero' } })
    vi.mocked(createPersonalEntry).mockResolvedValue('Actividad personal registrada correctamente.')
    byMonth([scheduled], [{ ...block, id: 'jan-block', fecha: '2027-01-02', hora_inicio: '06:10:00', hora_fin: '06:40:00', descripcion: 'Bloqueo nuevo de enero' }])
    fireEvent.click(within(form).getByRole('button', { name: 'Guardar actividad' }))
    const grid = screen.getByRole('region', { name: 'Horario de la semana' })
    expect(await within(grid).findByRole('button', { name: /Bloqueo de horario: Bloqueo nuevo de enero/ })).toBeInTheDocument()
    expect(createPersonalEntry).toHaveBeenCalledWith({ fecha: '2027-01-02', hora_inicio: '06:10', hora_fin: '06:40', descripcion: 'Bloqueo nuevo de enero' })
    expect(screen.getByText('Actividad personal registrada correctamente.')).toBeInTheDocument()
  })

  it('agenda.css declara solo clases propias de la Agenda en el bloque de la etapa 5.1', () => {
    const css = readFileSync(resolve('src/features/agenda/agenda.css'), 'utf8')
    const stage = css.slice(css.indexOf('/* Etapa 5.1'))
    const selectors = [...stage.matchAll(/(^|[\s,{}])\.([a-z][\w-]*)/g)].map((match) => match[2])
    expect(selectors.length).toBeGreaterThan(20)
    expect(selectors.filter((name) => !name.startsWith('agenda-'))).toEqual([])
  })
})
