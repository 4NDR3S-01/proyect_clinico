import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MedicalAppointmentsPage } from './MedicalAppointmentsPage'
import { cancelAppointment, getAgendaMonth, getPendingRequests, updateAgendaEntry } from '../agenda/agendaService'
import { mockListing } from '../../test/medicalListing'
import { MemoryRouter } from 'react-router-dom'
import { AuthContext } from '../auth/authContext'
// Etapa 7.1 · la página lee el estado de navegación («Abrir solicitud» desde una notificación): requiere un Router.

// Etapa 4.1: regresión de la modernización visual de Citas médicas (misma lógica clínica y mismas llamadas).
vi.mock('../agenda/agendaService', () => ({ getAgendaMonth: vi.fn(), getMedicalAppointments: vi.fn(), getPendingRequests: vi.fn(), createMedicalAppointment: vi.fn(), createPersonalEntry: vi.fn(), programRequest: vi.fn(), updateAgendaEntry: vi.fn(), cancelAppointment: vi.fn(), completeAppointment: vi.fn(), deleteAgendaEntry: vi.fn(), registerClinicalData: vi.fn() }))
const personal = { id: 'personal-1', paciente_id: null, fecha: '2026-10-05', hora_inicio: '08:00', hora_fin: '09:00', tipo: 'personal' as const, descripcion: 'Reunión personal', estado: null, diagnostico: null, tratamiento: null, observacion: null, paciente: null }
const medical = { ...personal, id: 'medical-1', paciente_id: 'patient-1', tipo: 'cita_medica' as const, descripcion: 'Control recibido', estado: 'programada' as const, paciente: { codigo_paciente: '001', nombres: 'Paciente recibido' }, hora_inicio: '10:00', hora_fin: '11:00' }
const done = { ...medical, id: 'medical-2', fecha: '2026-10-07', estado: 'completada' as const, descripcion: 'Limpieza', diagnostico: 'Dx', tratamiento: 'Tx', paciente: { codigo_paciente: '002', nombres: 'María López' } }
const pending = { ...medical, id: 'request-1', fecha: null, hora_inicio: null, hora_fin: null, descripcion: null, estado: 'pendiente' as const }

afterEach(() => { vi.useRealTimers() })
beforeEach(() => { vi.resetAllMocks(); mockListing([personal, medical, done]); vi.mocked(getPendingRequests).mockResolvedValue([pending]) })

async function renderOctober() {
  render(<AuthContext.Provider value={{ status: 'authenticated', user: { id: 'staff-1', name: 'Doctora', username: 'doctora', role: 'doctora', paciente_id: null, activo: true }, sessionError: null, login: async () => {}, logout: async () => {} }}><MemoryRouter><MedicalAppointmentsPage/></MemoryRouter></AuthContext.Provider>)
  fireEvent.change(screen.getByLabelText('Mes'), { target: { value: '2026-10' } })
  await screen.findAllByRole('button', { name: 'Ver detalles' })
}

describe('Etapa 4.1 · Citas médicas', () => {
  it('switches between «Por atender», «Completadas» and «Canceladas» from the shortcuts', async () => {
    await renderOctober()
    const shortcuts = screen.getByRole('group', { name: 'Filtrar por estado' })
    expect(within(shortcuts).queryByRole('button', { name: /Todas|Programadas/ })).not.toBeInTheDocument()
    expect(within(shortcuts).getByRole('button', { name: 'Por atender 1' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('heading', { name: 'Citas por atender' })).toBeInTheDocument()
    expect(screen.queryByText('María López')).not.toBeInTheDocument()
    fireEvent.click(within(shortcuts).getByRole('button', { name: 'Completadas 1' }))
    expect(await screen.findByText('María López')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Citas completadas' })).toBeInTheDocument()
    expect(within(shortcuts).getByRole('button', { name: 'Completadas 1' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByText('Paciente recibido')).not.toBeInTheDocument()
    // Pulsar de nuevo la vista activa no la quita: siempre hay una vista seleccionada.
    fireEvent.click(within(shortcuts).getByRole('button', { name: 'Completadas 1' }))
    expect(within(shortcuts).getByRole('button', { name: 'Completadas 1' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(within(shortcuts).getByRole('button', { name: 'Por atender 1' }))
    expect(await screen.findByText('Paciente recibido')).toBeInTheDocument()
  })

  it('collapses the secondary filters behind an accessible toggle on small screens', async () => {
    await renderOctober()
    const toggle = screen.getByRole('button', { name: 'Mostrar filtros' })
    const extra = document.getElementById('medical-filters-extra')!
    expect(toggle).toHaveAttribute('aria-controls', 'medical-filters-extra')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(extra).toHaveAttribute('data-open', 'false')
    expect(within(extra).getByLabelText('Mes')).toBeInTheDocument()
    fireEvent.click(toggle)
    expect(screen.getByRole('button', { name: 'Ocultar filtros' })).toHaveAttribute('aria-expanded', 'true')
    expect(extra).toHaveAttribute('data-open', 'true')
  })

  it('renders rows with schedule, patient, reason and a tone that matches the state', async () => {
    await renderOctober()
    const list = screen.getByRole('list', { name: 'Listado de citas' })
    const [first] = within(list).getAllByRole('listitem')
    expect(first).toHaveAttribute('data-agenda-tone', 'scheduled')
    expect(first).toHaveTextContent('10:00–11:00')
    expect(first).toHaveTextContent('Control recibido')
    fireEvent.click(screen.getByRole('button', { name: 'Completadas 1' }))
    const completed = await screen.findByText('Completada')
    expect(completed).toHaveClass('admin-pill-completed')
    expect(completed.closest('li')).toHaveAttribute('data-agenda-tone', 'completed')
  })

  it('exposes valid definition lists and a reschedule action in the details panel', async () => {
    await renderOctober()
    fireEvent.click(within(screen.getAllByRole('listitem')[0]).getByRole('button', { name: 'Ver detalles' }))
    const panel = screen.getByRole('region', { name: 'Detalles de la cita' })
    for (const list of panel.querySelectorAll('dl')) {
      for (const child of list.children) {
        expect(child.tagName).toBe('DIV')
        expect([...child.children].map((node) => node.tagName)).toEqual(['DT', 'DD'])
      }
    }
    expect(panel).toHaveTextContent('1 h')
    fireEvent.click(within(panel).getByRole('button', { name: 'Reprogramar cita' }))
    expect(screen.getByRole('dialog', { name: 'Editar cita médica' })).toBeInTheDocument()
  })

  it('does not offer rescheduling or cancellation for a completed appointment', async () => {
    await renderOctober()
    fireEvent.click(screen.getByRole('button', { name: 'Completadas 1' }))
    await screen.findByText('María López')
    fireEvent.click(within(screen.getAllByRole('listitem')[0]).getByRole('button', { name: 'Ver detalles' }))
    const panel = screen.getByRole('region', { name: 'Detalles de la cita' })
    expect(within(panel).queryByRole('button', { name: 'Reprogramar cita' })).not.toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'Cancelar cita' })).not.toBeInTheDocument()
  })

  it('warns about an overlap while rescheduling but still sends the same update', async () => {
    vi.mocked(updateAgendaEntry).mockResolvedValue('Cita actualizada')
    await renderOctober()
    fireEvent.click(screen.getByRole('button', { name: 'Opciones de cita para Paciente recibido' }))
    fireEvent.click(screen.getByRole('button', { name: 'Editar cita' }))
    const dialog = screen.getByRole('dialog', { name: 'Editar cita médica' })
    fireEvent.change(within(dialog).getByLabelText('Hora de inicio'), { target: { value: '08:30' } })
    fireEvent.change(within(dialog).getByLabelText('Hora de fin'), { target: { value: '09:30' } })
    expect(dialog).toHaveTextContent('Se cruza con un registro de 08:00–09:00')
    // Etapa 7.1 · horario de atención (backend 3a383c2): reprogramar exige fecha no pasada del mes en curso. Se fija el reloj a
    // jueves 1 de octubre de 2026, 07:00 en Guayaquil, para que la cita de octubre siga siendo reprogramable.
    vi.setSystemTime(new Date('2026-10-01T12:00:00Z'))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(updateAgendaEntry).toHaveBeenCalledWith('medical-1', { fecha: '2026-10-05', hora_inicio: '08:30', hora_fin: '09:30', descripcion: 'Control recibido' }))
  })

  it('explains the effect of cancelling and keeps the cancel endpoint', async () => {
    vi.mocked(cancelAppointment).mockResolvedValue('Cita cancelada correctamente.')
    await renderOctober()
    fireEvent.click(within(screen.getAllByRole('listitem')[0]).getByRole('button', { name: 'Ver detalles' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar cita' }))
    const dialog = screen.getByRole('dialog', { name: 'Cancelar cita médica' })
    expect(dialog).toHaveTextContent('5 de octubre de 2026 · 10:00–11:00')
    expect(dialog).toHaveTextContent('su horario se liberará')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar' }))
    await waitFor(() => expect(cancelAppointment).toHaveBeenCalledWith('medical-1'))
  })

  it('offers to remove local filters from the empty state without changing the month', async () => {
    await renderOctober()
    fireEvent.change(screen.getByLabelText('Buscar paciente'), { target: { value: 'sin coincidencias' } })
    expect(await screen.findByText('Sin citas en esta vista')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Quitar filtros' }))
    expect(screen.getByLabelText('Buscar paciente')).toHaveValue('')
    expect(screen.getByLabelText('Mes')).toHaveValue('2026-10')
    expect(await screen.findByText('Citas encontradas: 1')).toBeInTheDocument()
  })

  it('highlights pending requests that still need a schedule', async () => {
    await renderOctober()
    expect(screen.getByRole('tab', { name: /Solicitudes pendientes/ }).querySelector('[data-attention="true"]')).toHaveTextContent('1')
    fireEvent.click(screen.getByRole('tab', { name: /Solicitudes pendientes/ }))
    expect(screen.getByText('Por programar')).toBeInTheDocument()
  })

  it('does not read another month automatically when programming a request and offers an explicit lookup', async () => {
    await renderOctober()
    fireEvent.click(screen.getByRole('tab', { name: /Solicitudes pendientes/ }))
    const calls = vi.mocked(getAgendaMonth).mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: 'Programar' }))
    const dialog = screen.getByRole('dialog', { name: 'Programar solicitud' })
    fireEvent.click(within(dialog).getByRole('button', { name: /Seleccionar 5 de/ }))
    const today = new Date()
    if (today.getFullYear() !== 2026 || today.getMonth() !== 9) {
      expect(dialog).toHaveTextContent('Los horarios de ese mes aún no están cargados.')
      expect(dialog).not.toHaveTextContent('todo el horario está libre')
      expect(getAgendaMonth).toHaveBeenCalledTimes(calls)
      fireEvent.click(within(dialog).getByRole('button', { name: 'Consultar horarios de este día' }))
      await waitFor(() => expect(getAgendaMonth).toHaveBeenCalledWith(today.getMonth() + 1, today.getFullYear(), expect.any(AbortSignal)))
    }
    expect(await within(dialog).findByText(/Horarios ocupados este día/)).toBeInTheDocument()
  })

  it('shows the cached occupied slots of the loaded month while rescheduling, excluding the appointment itself', async () => {
    await renderOctober()
    const calls = vi.mocked(getAgendaMonth).mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: 'Opciones de cita para Paciente recibido' }))
    fireEvent.click(screen.getByRole('button', { name: 'Editar cita' }))
    const busy = within(screen.getByRole('dialog', { name: 'Editar cita médica' })).getByRole('list', { name: 'Horarios ocupados este día' })
    expect(within(busy).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['08:00–09:00 · Actividad personal'])
    expect(getAgendaMonth).toHaveBeenCalledTimes(calls)
  })

  it('forgets the selected appointment once it leaves the view so the panel does not reopen by itself', async () => {
    await renderOctober()
    fireEvent.click(within(screen.getAllByRole('listitem')[0]).getByRole('button', { name: 'Ver detalles' }))
    expect(screen.getByRole('region', { name: 'Detalles de la cita' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Completadas 1' }))
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Detalles de la cita' })).not.toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: 'Por atender 1' }))
    expect(await screen.findByText('Paciente recibido')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Detalles de la cita' })).not.toBeInTheDocument()
  })
})
