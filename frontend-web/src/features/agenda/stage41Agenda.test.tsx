import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { AgendaPage } from './AgendaPage'
import { createPersonalEntry, deleteAgendaEntry, getAgendaMonth } from './agendaService'
import { AuthContext } from '../auth/authContext'
import type { UserRole } from '../auth/authService'
import { durationMinutes, entryTone, formatDuration, initialsOf, summarizeEntries, weekdayOf } from './agendaDisplay'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const agendaCss = readFileSync(resolve('src/features/agenda/agenda.css'), 'utf8')
const medicalCss = readFileSync(resolve('src/features/medical-appointments/medical-appointments.css'), 'utf8')

// Etapa 4.1: regresión de la modernización visual de la Agenda (sin cambios de contrato).
vi.mock('./agendaService', () => ({ getAgendaMonth: vi.fn(), searchAgendaPatients: vi.fn(), getAppointmentSummary: vi.fn(), getPendingRequests: vi.fn(), createMedicalAppointment: vi.fn(), createPersonalEntry: vi.fn(), updateAgendaEntry: vi.fn(), deleteAgendaEntry: vi.fn() }))

const personal = { id: 'personal-1', paciente_id: null, fecha: '2026-10-05', hora_inicio: '08:00', hora_fin: '08:30', tipo: 'personal' as const, descripcion: 'Inventario', estado: null, diagnostico: null, tratamiento: null, observacion: null, paciente: null }
const scheduled = { ...personal, id: 'medical-1', tipo: 'cita_medica' as const, estado: 'programada' as const, hora_inicio: '10:00', hora_fin: '11:00', descripcion: 'Control recibido', paciente_id: 'patient-1', paciente: { codigo_paciente: '001', nombres: 'Paciente recibido' } }
const completed = { ...scheduled, id: 'medical-2', fecha: '2026-10-12', estado: 'completada' as const, descripcion: 'Limpieza' }
const cancelled = { ...scheduled, id: 'medical-3', hora_inicio: '12:00', hora_fin: '12:30', estado: 'cancelada' as const, descripcion: 'Cita anulada' }

beforeEach(() => { vi.resetAllMocks(); vi.mocked(getAgendaMonth).mockResolvedValue([personal, scheduled, completed, cancelled]) })

function renderAgenda(role: UserRole = 'doctora') {
  render(<AuthContext.Provider value={{ status: 'authenticated', user: { id: 'staff-1', name: 'Personal', username: 'personal', role, paciente_id: null, activo: true }, sessionError: null, login: async () => {}, logout: async () => {} }}><MemoryRouter initialEntries={['/agenda']}><AgendaPage/></MemoryRouter></AuthContext.Provider>)
}
function selectOctober() {
  fireEvent.click(screen.getByRole('button', { name: /seleccionar año y mes/i }))
  const year = new Date().getFullYear()
  const page = Math.floor(year / 12) * 12
  for (let current = page; current > 2026; current -= 12) fireEvent.click(screen.getByRole('button', { name: 'Años anteriores' }))
  for (let current = page; current + 11 < 2026; current += 12) fireEvent.click(screen.getByRole('button', { name: 'Años siguientes' }))
  fireEvent.click(screen.getByRole('button', { name: '2026' }))
  fireEvent.click(screen.getByRole('button', { name: 'octubre' }))
}

describe('Etapa 4.1 · utilidades de presentación', () => {
  it('derives tone, duration, initials and weekday without timezone drift', () => {
    expect(entryTone(personal)).toBe('personal')
    expect(entryTone(scheduled)).toBe('scheduled')
    expect(entryTone(completed)).toBe('completed')
    expect(entryTone(cancelled)).toBe('cancelled')
    expect(durationMinutes('10:00:00', '11:15:00')).toBe(75)
    expect(durationMinutes('11:00', '10:00')).toBeNull()
    expect(formatDuration(75)).toBe('1 h 15 min')
    expect(formatDuration(30)).toBe('30 min')
    expect(initialsOf('lucía ficticia mora')).toBe('LF')
    expect(weekdayOf('2026-10-05')).toBe('lunes')
    expect(summarizeEntries([personal, scheduled, completed, cancelled])).toEqual({ scheduled: 1, completed: 1, cancelled: 1, personal: 1 })
  })
})

describe('Etapa 4.1 · Agenda', () => {
  it('summarizes the month by state and marks each day with one indicator per record', async () => {
    renderAgenda()
    selectOctober()
    const summary = await screen.findByRole('region', { name: 'Resumen del mes' })
    await waitFor(() => expect(within(summary).getByText('Programadas').closest('div')).toHaveTextContent('1'))
    expect(within(summary).getByText('Completadas').closest('div')).toHaveTextContent('1')
    expect(within(summary).getByText('Canceladas').closest('div')).toHaveTextContent('1')
    expect(within(summary).getByText('Actividades personales').closest('div')).toHaveTextContent('1')
    const day = screen.getByRole('button', { name: /Seleccionar 5 de octubre de 2026, 3 registros/ })
    expect([...day.querySelectorAll('.agenda-day-dots i')].map((dot) => dot.getAttribute('data-agenda-tone'))).toEqual(['personal', 'scheduled', 'cancelled'])
  })

  it('shows the time range, duration and state in each record row', async () => {
    renderAgenda()
    selectOctober()
    const bookings = screen.getByRole('region', { name: 'Registros agendados' })
    const row = (await within(bookings).findByText('Control recibido')).closest('li')!
    expect(row).toHaveAttribute('data-agenda-tone', 'scheduled')
    expect(row.querySelector('time')).toHaveTextContent('10:00 – 11:00')
    expect(row).toHaveTextContent('Cita médica · 1 h')
    expect(within(row).getByLabelText('Estado: programada')).toHaveClass('admin-pill-ready')
    expect(within(bookings).getAllByText('lunes')).toHaveLength(2)
  })

  it('opens the existing booking flow from the header for the selected day (doctora only)', async () => {
    renderAgenda()
    selectOctober()
    fireEvent.click(screen.getByRole('button', { name: /Seleccionar 5 de octubre/ }))
    fireEvent.click(within(screen.getByRole('form', { name: 'Agendar cita médica' })).getByRole('button', { name: 'Cancelar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Programar cita' }))
    const form = await screen.findByRole('form', { name: 'Agendar cita médica' })
    expect(within(form).getByText('5 de octubre de 2026')).toBeInTheDocument()
  })

  // Etapa 7.1 · backend 3a383c2: la asistente gestiona citas, así que también ve «Programar cita».
  it('shows the header booking action to the assistant', () => {
    renderAgenda('asistente')
    expect(screen.getByRole('button', { name: 'Programar cita' })).toBeInTheDocument()
  })

  it('lists the occupied slots of the day, warns about overlaps and still lets the backend decide', async () => {
    vi.mocked(createPersonalEntry).mockResolvedValue('Actividad personal registrada correctamente.')
    renderAgenda()
    selectOctober()
    await screen.findAllByText('Control recibido')
    fireEvent.click(screen.getByRole('button', { name: /Seleccionar 5 de octubre/ }))
    const form = screen.getByRole('form', { name: 'Agendar cita médica' })
    const busy = within(form).getByRole('list', { name: 'Horarios ocupados este día' })
    expect(within(busy).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['08:00–08:30 · Actividad personal', '10:00–11:00 · Cita médica'])
    const kinds = within(form).getByRole('group', { name: 'Tipo de registro' })
    expect(within(kinds).getByRole('button', { name: 'Cita médica' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(within(kinds).getByRole('button', { name: 'Actividad personal' }))
    const personalForm = screen.getByRole('form', { name: 'Agendar actividad personal' })
    fireEvent.change(within(personalForm).getByLabelText('Hora de inicio'), { target: { value: '10:30' } })
    fireEvent.change(within(personalForm).getByLabelText('Hora de fin'), { target: { value: '11:30' } })
    expect(personalForm).toHaveTextContent('Duración: 1 h · Se cruza con un registro de 10:00–11:00')
    fireEvent.change(within(personalForm).getByLabelText('Descripción'), { target: { value: 'Reunión' } })
    fireEvent.submit(personalForm)
    await waitFor(() => expect(createPersonalEntry).toHaveBeenCalledWith({ fecha: '2026-10-05', hora_inicio: '10:30', hora_fin: '11:30', descripcion: 'Reunión' }))
  })

  it('closes the record menu with Escape or an outside click', async () => {
    renderAgenda()
    selectOctober()
    const trigger = await screen.findByRole('button', { name: /Más opciones para Control recibido/ })
    fireEvent.click(trigger)
    expect(screen.getByRole('button', { name: 'Editar' })).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument()
    fireEvent.click(trigger)
    fireEvent.mouseDown(document.body)
    expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument()
  })

  it('confirms deletion with the current schedule and the same endpoint', async () => {
    vi.mocked(deleteAgendaEntry).mockResolvedValue('Registro eliminado correctamente.')
    renderAgenda()
    selectOctober()
    fireEvent.click(await screen.findByRole('button', { name: /Más opciones para Control recibido/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }))
    const form = screen.getByRole('form', { name: 'Eliminar registro de agenda' })
    expect(form).toHaveTextContent('Cita médica · horario actual')
    expect(form).toHaveTextContent('10:00–11:00')
    expect(form).toHaveTextContent('Esta acción no se puede deshacer.')
    fireEvent.click(within(form).getByRole('button', { name: 'Eliminar' }))
    await waitFor(() => expect(deleteAgendaEntry).toHaveBeenCalledWith('medical-1'))
  })

  it('reads the occupied slots of another month on demand and never claims the day is free without data', async () => {
    const december = { ...personal, id: 'personal-dec', fecha: '2026-12-02', hora_inicio: '09:00', hora_fin: '09:30', descripcion: 'Diciembre' }
    vi.mocked(getAgendaMonth).mockImplementation(async (mes: number) => mes === 12 ? [december] : [personal, scheduled, completed, cancelled])
    renderAgenda()
    selectOctober()
    fireEvent.click(await screen.findByRole('button', { name: /Más opciones para Control recibido/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }))
    const form = screen.getByRole('form', { name: 'Editar registro de agenda' })
    expect(within(form).getByRole('list', { name: 'Horarios ocupados este día' })).toHaveTextContent('08:00–08:30 · Actividad personal')
    const calls = vi.mocked(getAgendaMonth).mock.calls.length
    fireEvent.change(within(form).getByLabelText('Fecha'), { target: { value: '2026-12-02' } })
    expect(form).toHaveTextContent('Los horarios de ese mes aún no están cargados.')
    expect(form).not.toHaveTextContent('todo el horario está libre')
    fireEvent.change(within(form).getByLabelText('Hora de inicio'), { target: { value: '09:15' } })
    expect(form).toHaveTextContent('Disponibilidad sin comprobar en pantalla')
    expect(getAgendaMonth).toHaveBeenCalledTimes(calls)
    fireEvent.click(within(form).getByRole('button', { name: 'Consultar horarios de este día' }))
    await waitFor(() => expect(getAgendaMonth).toHaveBeenCalledWith(12, 2026, expect.any(AbortSignal)))
    expect(await within(form).findByRole('list', { name: 'Horarios ocupados este día' })).toHaveTextContent('09:00–09:30 · Actividad personal')
    expect(form).toHaveTextContent('Se cruza con un registro de 09:00–09:30')
  })

  it('reports a failed lookup of another month and lets the user retry', async () => {
    vi.mocked(getAgendaMonth).mockImplementation(async (mes: number) => { if (mes === 1) throw new Error('500'); return [personal, scheduled, completed, cancelled] })
    renderAgenda()
    selectOctober()
    fireEvent.click(await screen.findByRole('button', { name: /Más opciones para Control recibido/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }))
    const form = screen.getByRole('form', { name: 'Editar registro de agenda' })
    fireEvent.change(within(form).getByLabelText('Fecha'), { target: { value: '2027-01-15' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Consultar horarios de este día' }))
    expect(await within(form).findByText('No fue posible consultar los horarios de este día.')).toBeInTheDocument()
    expect(within(form).getByRole('button', { name: 'Reintentar consulta' })).toBeInTheDocument()
    expect(form).not.toHaveTextContent('todo el horario está libre')
  })
})

describe('Etapa 4.1 · aislamiento de estilos', () => {
  const selectors = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@keyframes[^{]+\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g, '')
    .replace(/@(media|supports)[^{]+\{/g, '')
    .match(/[^{}@;]+(?=\{)/g)!.map((selector) => selector.trim()).filter((selector) => selector && !selector.startsWith('@') && !selector.startsWith('('))
  it.each([['agenda.css', agendaCss], ['medical-appointments.css', medicalCss]])('%s only targets agenda, appointment or its own dialog selectors', (_, css) => {
    for (const rule of selectors(css)) for (const part of rule.split(',')) expect(part.trim()).toMatch(/^(\.agenda-|\.medical-|\.admin-dialog-panel(:has\(\.(medical|agenda)-|\[aria-labelledby="agenda-))/)
    expect(css).not.toMatch(/\[data-tone=/)
  })
})
