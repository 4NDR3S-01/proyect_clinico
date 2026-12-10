import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MedicalAppointmentsPage } from './MedicalAppointmentsPage'
import * as clinicalQuery from '../../services/clinicalQuery'
import { attendAppointment, cancelAppointment, completeAppointment, createMedicalAppointment, createPersonalEntry, deleteAgendaEntry, getMedicalAppointments, getPendingRequests, programRequest, registerClinicalData, updateAgendaEntry, type MedicalView } from '../agenda/agendaService'
import { listingOf, mockListing, mockListingOnce } from '../../test/medicalListing'
import { getActiveServices } from '../catalog/catalogService'
import { MemoryRouter } from 'react-router-dom'
import { AuthContext } from '../auth/authContext'
import { setClinicalViewState } from '../../services/clinicalViewState'
// Etapa 7.1 · la página lee el estado de navegación («Abrir solicitud» desde una notificación): requiere un Router.

vi.mock('../catalog/catalogService', () => ({ getActiveServices: vi.fn() }))
vi.mock('../agenda/agendaService', () => ({ getAgendaMonth: vi.fn(), getMedicalAppointments: vi.fn(), getPendingRequests: vi.fn(), createMedicalAppointment: vi.fn(), createPersonalEntry: vi.fn(), programRequest: vi.fn(), updateAgendaEntry: vi.fn(), attendAppointment: vi.fn(), cancelAppointment: vi.fn(), completeAppointment: vi.fn(), deleteAgendaEntry: vi.fn(), registerClinicalData: vi.fn() }))
const personal = { id: 'personal-1', paciente_id: null, fecha: '2026-10-05', hora_inicio: '08:00', hora_fin: '09:00', tipo: 'personal' as const, descripcion: 'Reunión personal', estado: null, diagnostico: null, tratamiento: null, observacion: null, paciente: null }
const medical = { ...personal, id: 'medical-1', paciente_id: 'patient-1', tipo: 'cita_medica' as const, descripcion: 'Control recibido', estado: 'programada' as const, paciente: { codigo_paciente: '001', nombres: 'Paciente recibido' }, hora_inicio: '10:00', hora_fin: '11:00' }
const readyMedical = { ...medical, diagnostico: 'Diagnóstico previo', tratamiento: 'Tratamiento previo' }
const doneMedical = { ...medical, estado: 'completada' as const }
const previousClinical = { diagnostico: 'Diagnóstico previo', tratamiento: 'Tratamiento previo', observacion: null }
const cleaning = { id: 'service-1', categoria_id: 'category-1', nombre: 'Limpieza dental', descripcion: 'Profilaxis', imagen: null, precio: '35.00', duracion_minutos: 45, activo: true }
const pending = { ...medical, id: 'request-1', fecha: null, hora_inicio: null, hora_fin: null, descripcion: null, estado: 'pendiente' as const }

afterEach(() => { vi.useRealTimers() })
beforeEach(() => { vi.resetAllMocks(); mockListing([personal, medical]); vi.mocked(getPendingRequests).mockResolvedValue([pending]); vi.mocked(getActiveServices).mockResolvedValue([]) })
afterEach(() => { vi.unstubAllGlobals() })

async function renderOctober(view?: MedicalView) {
  // La pantalla abre en «Por atender»; las pruebas de citas completadas o canceladas abren directamente su vista.
  if (view) setClinicalViewState('appointments.view', view)
  render(<AuthContext.Provider value={{ status: 'authenticated', user: { id: 'staff-1', name: 'Doctora', username: 'doctora', role: 'doctora', paciente_id: null, activo: true }, sessionError: null, login: async () => {}, logout: async () => {} }}><MemoryRouter><MedicalAppointmentsPage/></MemoryRouter></AuthContext.Provider>)
  fireEvent.change(screen.getByLabelText('Mes'), { target: { value: '2026-10' } })
  await screen.findAllByRole('button', { name: 'Ver detalles' })
}

describe('MedicalAppointmentsPage', () => {
  it.each(['cancel', 'delete'] as const)('identifies reservations in the %s confirmation and uses their appointment ID', async (kind) => {
    mockListing([{ ...medical, paciente_id: null, paciente: null, nombre_reserva: 'Ana Reserva' }])
    vi.mocked(cancelAppointment).mockResolvedValue('Cancelada')
    vi.mocked(deleteAgendaEntry).mockResolvedValue('Eliminada')
    await renderOctober()
    if (kind === 'cancel') {
      fireEvent.click(screen.getByRole('button', { name: 'Ver detalles' }))
      fireEvent.click(screen.getByRole('button', { name: 'Cancelar cita' }))
    } else {
      fireEvent.click(screen.getByRole('button', { name: 'Opciones de cita para Ana Reserva' }))
      fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }))
    }
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(/Ana Reserva/)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar' }))
    await waitFor(() => expect(kind === 'cancel' ? cancelAppointment : deleteAgendaEntry).toHaveBeenCalledWith('medical-1'))
  })

  it('completes an unregistered reservation without clinical fields or actions', async () => {
    const stale = vi.spyOn(clinicalQuery, 'markClinicalQueriesStale')
    mockListing([{ ...medical, paciente_id: null, paciente: null, nombre_reserva: 'Ana Reserva' }])
    vi.mocked(attendAppointment).mockResolvedValue('Reserva completada')
    await renderOctober()
    expect(screen.getByText('Ana Reserva')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Buscar paciente'), { target: { value: 'ana reserva' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalles' }))
    const details = screen.getByRole('region', { name: 'Detalles de la cita' })
    expect(within(details).queryByText('Diagnóstico')).not.toBeInTheDocument()
    expect(within(details).queryByRole('button', { name: /datos clínicos/ })).not.toBeInTheDocument()
    fireEvent.click(within(details).getByRole('button', { name: 'Atender cita' }))
    const form = screen.getByRole('form', { name: 'Atender cita' })
    expect(within(form).queryByText(/deben estar registrados/)).not.toBeInTheDocument()
    fireEvent.change(within(form).getByLabelText('Actividad realizada'), { target: { value: 'Consulta' } })
    fireEvent.change(within(form).getByLabelText('Precio'), { target: { value: '20' } })
    fireEvent.submit(form)
    await waitFor(() => expect(attendAppointment).toHaveBeenCalledWith('medical-1', { servicio_id: null, actividad: 'Consulta', precio: 20 }))
    expect(registerClinicalData).not.toHaveBeenCalled()
    expect(stale).toHaveBeenCalledWith(['cash'])
    expect(stale).toHaveBeenCalledWith(['activities'])
    expect(stale).toHaveBeenCalledWith(['activities-total'])
    stale.mockRestore()
  })

  it('loads the confirmed month and shows only received medical appointments', async () => {
    await renderOctober()
    expect(getMedicalAppointments).toHaveBeenCalledWith(expect.objectContaining({ mes: 10, anio: 2026 }), expect.any(AbortSignal))
    expect(screen.getByText('Citas encontradas: 1')).toBeInTheDocument()
    const appointments = screen.getByRole('region', { name: 'Citas registradas' })
    expect(within(appointments).getByText('Paciente recibido')).toBeInTheDocument()
    expect(within(appointments).getByText('Código: 001')).toBeInTheDocument()
    expect(within(appointments).getByText(/5 de octubre de 2026/)).toBeInTheDocument()
    expect(screen.queryByText('Reunión personal')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cita médica' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Actividad personal' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Aceptar|Rechazar/ })).not.toBeInTheDocument()
    expect(createMedicalAppointment).not.toHaveBeenCalled()
    expect(createPersonalEntry).not.toHaveBeenCalled()
  })

  it('hides cancelled appointments from «Por atender» and asks the server for the cancelled view', async () => {
    mockListing([personal, medical, { ...medical, id: 'cancelled-1', descripcion: 'Cita cancelada', estado: 'cancelada' }])
    await renderOctober()
    const shortcuts = screen.getByRole('group', { name: 'Filtrar por estado' })
    expect(within(shortcuts).getByRole('button', { name: 'Por atender 1' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByText('Cita cancelada')).not.toBeInTheDocument()
    fireEvent.click(within(shortcuts).getByRole('button', { name: 'Canceladas 1' }))
    await waitFor(() => expect(getMedicalAppointments).toHaveBeenLastCalledWith(expect.objectContaining({ vista: 'cancelada', mes: 10, anio: 2026, page: 1 }), expect.any(AbortSignal)))
    expect(await screen.findByText('Cita cancelada')).toBeInTheDocument()
    expect(screen.queryByText('Control recibido')).not.toBeInTheDocument()
    expect(within(shortcuts).getByRole('button', { name: 'Canceladas 1' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('searches patients by name or code on the server and clears the filters', async () => {
    mockListing([medical, { ...medical, id: 'medical-2', descripcion: 'Otro control', paciente: { codigo_paciente: '002', nombres: 'María López' } }])
    await renderOctober()
    fireEvent.change(screen.getByLabelText('Buscar paciente'), { target: { value: '002' } })
    expect(await screen.findByText('Citas encontradas: 1')).toBeInTheDocument()
    expect(getMedicalAppointments).toHaveBeenLastCalledWith(expect.objectContaining({ buscar: '002' }), expect.any(AbortSignal))
    expect(screen.getByText('María López')).toBeInTheDocument()
    expect(screen.queryByText('Paciente recibido')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Buscar paciente'), { target: { value: 'paciente recibido' } })
    expect(await screen.findByText('Paciente recibido')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
    expect(screen.getByLabelText('Buscar paciente')).toHaveValue('')
    expect(screen.getByLabelText('Mes')).toHaveValue(`${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`)
    expect(screen.getByLabelText('Día')).toHaveValue('todos')
    expect(screen.queryByLabelText('Estado')).not.toBeInTheDocument()
  })

  it('pages the appointments 20 at a time through the server', async () => {
    mockListing(Array.from({ length: 25 }, (_, index) => ({ ...medical, id: `medical-${index}`, hora_inicio: `${String(7 + Math.floor(index / 2)).padStart(2, '0')}:${index % 2 ? '30' : '00'}`, paciente: { codigo_paciente: String(index).padStart(3, '0'), nombres: `Paciente ${index}` } })))
    await renderOctober()
    expect(screen.getByText('Citas encontradas: 25')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Ver detalles' })).toHaveLength(20)
    const pages = screen.getByRole('navigation', { name: 'Páginas de citas médicas' })
    expect(within(pages).getByText('Página 1 de 2')).toBeInTheDocument()
    expect(screen.getByText('Paciente 0')).toBeInTheDocument()
    fireEvent.click(within(pages).getByRole('button', { name: 'Siguiente' }))
    expect(await screen.findByText('Paciente 24')).toBeInTheDocument()
    expect(getMedicalAppointments).toHaveBeenLastCalledWith(expect.objectContaining({ vista: 'por_atender', page: 2 }), expect.any(AbortSignal))
    expect(screen.getAllByRole('button', { name: 'Ver detalles' })).toHaveLength(5)
    expect(screen.queryByText('Paciente 0')).not.toBeInTheDocument()
  })

  it('places real pending requests in a separate tab without duplicating them', async () => {
    await renderOctober()
    const registeredTab = screen.getByRole('tab', { name: /Citas registradas.*1/ })
    expect(registeredTab).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: /Solicitudes pendientes.*1/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Programar' })).not.toBeInTheDocument()
    registeredTab.focus()
    fireEvent.keyDown(registeredTab, { key: 'ArrowRight' })
    expect(screen.getByRole('tab', { name: /Solicitudes pendientes.*1/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('button', { name: 'Programar' })).toBeInTheDocument()
    expect(screen.queryByText('Control recibido')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Buscar paciente'), { target: { value: '999' } })
    expect(screen.getByText('Sin solicitudes pendientes')).toBeInTheDocument()
  })

  it('shows each view with its own counter and status badge', async () => {
    mockListing([
      medical,
      { ...medical, id: 'completed-month', estado: 'completada' },
      { ...medical, id: 'cancelled-month', estado: 'cancelada' },
    ])
    await renderOctober()
    const shortcuts = screen.getByRole('group', { name: 'Filtrar por estado' })
    expect(within(shortcuts).getAllByRole('button').map((button) => button.textContent)).toEqual(['Por atender 1', 'Completadas 1', 'Canceladas 1'])
    const appointments = screen.getByRole('region', { name: 'Citas registradas' })
    expect(within(appointments).getByText('Programada')).toHaveClass('admin-pill-ready')
    expect(within(appointments).queryByText('Completada')).not.toBeInTheDocument()
    fireEvent.click(within(shortcuts).getByRole('button', { name: 'Completadas 1' }))
    expect(await within(appointments).findByText('Completada')).toHaveClass('admin-pill-completed')
    fireEvent.click(within(shortcuts).getByRole('button', { name: 'Canceladas 1' }))
    expect(await within(appointments).findByText('Cancelada')).toHaveClass('admin-pill-cancelled')
  })

  it('loads another month through the existing monthly endpoint', async () => {
    await renderOctober()
    fireEvent.change(screen.getByLabelText('Mes'), { target: { value: '2026-11' } })
    await waitFor(() => expect(getMedicalAppointments).toHaveBeenCalledWith(expect.objectContaining({ mes: 11, anio: 2026 }), expect.any(AbortSignal)))
  })

  it('programs a real pending request with a selected date and refetches both views', async () => {
    vi.mocked(programRequest).mockResolvedValue('Solicitud programada correctamente.')
    await renderOctober()
    fireEvent.click(screen.getByRole('tab', { name: /Solicitudes pendientes/ }))
    const beforeMonth = vi.mocked(getMedicalAppointments).mock.calls.length
    const beforePending = vi.mocked(getPendingRequests).mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: 'Programar' }))
    const dialog = screen.getByRole('dialog', { name: 'Programar solicitud' })
    const today = new Date()
    const selectedDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-05`
    const day = within(dialog).getByRole('button', { name: /Seleccionar 5 de/ })
    fireEvent.click(day)
    expect(day).toHaveAttribute('aria-pressed', 'true')
    fireEvent.change(within(dialog).getByLabelText('Hora de inicio'), { target: { value: '11:00' } })
    fireEvent.change(within(dialog).getByLabelText('Hora de fin'), { target: { value: '12:00' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(programRequest).toHaveBeenCalledExactlyOnceWith('request-1', { fecha: selectedDate, hora_inicio: '11:00', hora_fin: '12:00' }))
    await waitFor(() => expect(getMedicalAppointments).toHaveBeenCalledTimes(beforeMonth + 1))
    expect(getPendingRequests).toHaveBeenCalledTimes(beforePending + 1)
  })

  it('moves calendar focus across months with the keyboard before selecting a date', async () => {
    await renderOctober()
    fireEvent.click(screen.getByRole('tab', { name: /Solicitudes pendientes/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Programar' }))
    const dialog = screen.getByRole('dialog', { name: 'Programar solicitud' })
    const currentMonth = new Date()
    const currentLabel = new Intl.DateTimeFormat('es-EC', { month: 'long', year: 'numeric' }).format(currentMonth)
    expect(within(dialog).getByRole('button', { name: `Seleccionar ${currentMonth.getDate()} de ${currentLabel}` })).toHaveAttribute('aria-current', 'date')
    const firstDay = within(dialog).getByRole('button', { name: `Seleccionar 1 de ${currentLabel}` })
    fireEvent.keyDown(firstDay, { key: 'ArrowLeft' })
    const lastPreviousDay = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), 0)
    const previousLabel = new Intl.DateTimeFormat('es-EC', { month: 'long', year: 'numeric' }).format(lastPreviousDay)
    await waitFor(() => expect(within(dialog).getByRole('button', { name: `Seleccionar ${lastPreviousDay.getDate()} de ${previousLabel}` })).toHaveFocus())
    expect(within(dialog).getByRole('group', { name: 'Fecha' })).toBeInTheDocument()
    expect(programRequest).not.toHaveBeenCalled()
  })

  it('keeps date and time validation before programming a request', async () => {
    await renderOctober()
    fireEvent.click(screen.getByRole('tab', { name: /Solicitudes pendientes/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Programar' }))
    const dialog = screen.getByRole('dialog', { name: 'Programar solicitud' })
    fireEvent.change(within(dialog).getByLabelText('Hora de inicio'), { target: { value: '11:00' } })
    fireEvent.change(within(dialog).getByLabelText('Hora de fin'), { target: { value: '12:00' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }))
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Revisa la fecha y el horario')
    expect(programRequest).not.toHaveBeenCalled()
  })

  it('shows backend 422 from programming without optimistic insertion', async () => {
    vi.mocked(programRequest).mockRejectedValueOnce({ isAxiosError: true, response: { status: 422, data: { message: 'Horario inválido.' } } })
    await renderOctober()
    fireEvent.click(screen.getByRole('tab', { name: /Solicitudes pendientes/ }))
    const calls = vi.mocked(getMedicalAppointments).mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: 'Programar' }))
    const dialog = screen.getByRole('dialog', { name: 'Programar solicitud' })
    fireEvent.click(within(dialog).getByRole('button', { name: /Seleccionar 5 de/ }))
    fireEvent.change(within(dialog).getByLabelText('Hora de inicio'), { target: { value: '10:00' } })
    fireEvent.change(within(dialog).getByLabelText('Hora de fin'), { target: { value: '11:00' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Horario inválido.')
    expect(getMedicalAppointments).toHaveBeenCalledTimes(calls)
  })

  it('edits an existing appointment with the confirmed fields', async () => {
    vi.mocked(updateAgendaEntry).mockResolvedValue('Registro actualizado correctamente.')
    await renderOctober()
    fireEvent.click(screen.getByRole('button', { name: 'Opciones de cita para Paciente recibido' }))
    fireEvent.click(screen.getByRole('button', { name: 'Editar cita' }))
    const dialog = screen.getByRole('dialog', { name: 'Editar cita médica' })
    expect(within(dialog).getByText('Paciente recibido')).toBeInTheDocument()
    expect(within(dialog).getByText('Código: 001')).toBeInTheDocument()
    const date = within(dialog).getByLabelText('Fecha de la cita *')
    expect(date).toHaveAttribute('type', 'date')
    expect(date).toHaveValue('2026-10-05')
    fireEvent.change(date, { target: { value: '2026-10-06' } })
    fireEvent.change(within(dialog).getByLabelText('Descripción'), { target: { value: 'Cambio' } })
    // Etapa 7.1 · horario de atención (backend 3a383c2): reprogramar exige fecha no pasada del mes en curso. Se fija el reloj a
    // jueves 1 de octubre de 2026, 07:00 en Guayaquil, para que la cita de octubre siga siendo reprogramable.
    vi.setSystemTime(new Date('2026-10-01T12:00:00Z'))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(updateAgendaEntry).toHaveBeenCalledExactlyOnceWith('medical-1', { fecha: '2026-10-06', hora_inicio: '10:00', hora_fin: '11:00', descripcion: 'Cambio' }))
  })

  it.each([
    ['Cancelar cita', 'Cancelar cita médica', cancelAppointment],
    ['Eliminar', 'Eliminar registro', deleteAgendaEntry],
  ] as const)('confirms %s and refetches the monthly list', async (action, title, mutation) => {
    vi.mocked(mutation).mockResolvedValue('Operación completada.')
    await renderOctober()
    const calls = vi.mocked(getMedicalAppointments).mock.calls.length
    if (action === 'Eliminar') fireEvent.click(screen.getByRole('button', { name: 'Opciones de cita para Paciente recibido' }))
    else fireEvent.click(screen.getByRole('button', { name: 'Ver detalles' }))
    fireEvent.click(screen.getByRole('button', { name: action }))
    expect(mutation).not.toHaveBeenCalled()
    const dialog = screen.getByRole('dialog', { name: title })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar' }))
    await waitFor(() => expect(mutation).toHaveBeenCalledExactlyOnceWith('medical-1'))
    await waitFor(() => expect(getMedicalAppointments).toHaveBeenCalledTimes(calls + 1))
  })

  it('asks for an activity and price, then completes the appointment with one request', async () => {
    vi.mocked(attendAppointment).mockResolvedValue('Cita marcada como completada.')
    mockListing([readyMedical])
    await renderOctober()
    const calls = vi.mocked(getMedicalAppointments).mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalles' }))
    fireEvent.click(screen.getByRole('button', { name: 'Atender cita' }))
    const dialog = screen.getByRole('dialog', { name: 'Atender cita' })
    expect(within(dialog).getByText(/Actividades/)).toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText('Actividad realizada'), { target: { value: 'Limpieza dental' } })
    fireEvent.change(within(dialog).getByLabelText('Precio'), { target: { value: '35.50' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Completar cita' }))
    await waitFor(() => expect(attendAppointment).toHaveBeenCalledExactlyOnceWith('medical-1', { ...previousClinical, servicio_id: null, actividad: 'Limpieza dental', precio: 35.5 }))
    await waitFor(() => expect(getMedicalAppointments).toHaveBeenCalledTimes(calls + 1))
    expect(await screen.findByText('Cita marcada como completada.')).toBeInTheDocument()
  })

  it('requires a valid activity and price before completing', async () => {
    mockListing([readyMedical])
    await renderOctober()
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalles' }))
    fireEvent.click(screen.getByRole('button', { name: 'Atender cita' }))
    const dialog = screen.getByRole('dialog', { name: 'Atender cita' })
    const complete = within(dialog).getByRole('button', { name: 'Completar cita' })
    fireEvent.click(complete)
    expect(within(dialog).getByRole('alert')).toHaveTextContent('actividad')
    fireEvent.change(within(dialog).getByLabelText('Actividad realizada'), { target: { value: 'Limpieza dental' } })
    fireEvent.change(within(dialog).getByLabelText('Precio'), { target: { value: '35.999' } })
    fireEvent.click(complete)
    expect(within(dialog).getByRole('alert')).toHaveTextContent('precio')
    expect(attendAppointment).not.toHaveBeenCalled()
  })

  it('blocks a second completion while the first request is pending', async () => {
    vi.mocked(attendAppointment).mockReturnValue(new Promise(() => {}))
    mockListing([readyMedical])
    await renderOctober()
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalles' }))
    fireEvent.click(screen.getByRole('button', { name: 'Atender cita' }))
    const dialog = screen.getByRole('dialog', { name: 'Atender cita' })
    fireEvent.change(within(dialog).getByLabelText('Actividad realizada'), { target: { value: 'Limpieza dental' } })
    fireEvent.change(within(dialog).getByLabelText('Precio'), { target: { value: '35.50' } })
    const form = within(dialog).getByRole('form', { name: 'Atender cita' })
    fireEvent.submit(form)
    fireEvent.submit(form)
    expect(attendAppointment).toHaveBeenCalledTimes(1)
    expect(within(dialog).getByRole('button', { name: 'Guardando…' })).toBeDisabled()
  })

  it('moves focus to the page heading when deleting removes the original action', async () => {
    vi.mocked(getPendingRequests).mockResolvedValue([])
    vi.mocked(deleteAgendaEntry).mockResolvedValue('Registro eliminado correctamente.')
    await renderOctober()
    mockListing([])
    fireEvent.click(screen.getByRole('button', { name: 'Opciones de cita para Paciente recibido' }))
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Eliminar registro' })).getByRole('button', { name: 'Confirmar' }))
    expect(await screen.findByText('Sin citas en esta vista')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Citas médicas' })).toHaveFocus()
  })

  it('registers clinical data and shows the confirmed values after refetch', async () => {
    mockListingOnce([doneMedical]).mockImplementationOnce(listingOf([{ ...doneMedical, diagnostico: 'Diagnóstico recibido', tratamiento: 'Tratamiento recibido' }]))
    vi.mocked(registerClinicalData).mockResolvedValue('Datos clínicos registrados correctamente.')
    await renderOctober('completada')
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalles' }))
    fireEvent.click(screen.getByRole('button', { name: 'Editar datos clínicos' }))
    const dialog = screen.getByRole('dialog', { name: 'Editar datos clínicos' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar cambios' }))
    expect(within(dialog).getByRole('alert')).toHaveTextContent('El diagnóstico y el tratamiento son obligatorios.')
    fireEvent.change(within(dialog).getByLabelText('Diagnóstico * (obligatorio)'), { target: { value: 'Diagnóstico recibido' } })
    fireEvent.change(within(dialog).getByLabelText('Tratamiento * (obligatorio)'), { target: { value: 'Tratamiento recibido' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(registerClinicalData).toHaveBeenCalledExactlyOnceWith('medical-1', { diagnostico: 'Diagnóstico recibido', tratamiento: 'Tratamiento recibido', observacion: null }))
    expect(await screen.findByText('Datos clínicos registrados correctamente.')).toBeInTheDocument()
    expect(screen.getByText(/Diagnóstico recibido/)).toBeInTheDocument()
    expect(screen.getByText(/Tratamiento recibido/)).toBeInTheDocument()
  })

  it('preloads existing clinical fields for a completed appointment', async () => {
    mockListing([{ ...medical, estado: 'completada', diagnostico: 'Diagnóstico previo', tratamiento: 'Tratamiento previo', observacion: 'Observación previa' }])
    await renderOctober('completada')
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalles' }))
    fireEvent.click(screen.getByRole('button', { name: 'Editar datos clínicos' }))
    const dialog = screen.getByRole('dialog', { name: 'Editar datos clínicos' })
    expect(within(dialog).getByLabelText('Diagnóstico * (obligatorio)')).toHaveValue('Diagnóstico previo')
    expect(within(dialog).getByLabelText('Tratamiento * (obligatorio)')).toHaveValue('Tratamiento previo')
    expect(within(dialog).getByLabelText('Observación (opcional)')).toHaveValue('Observación previa')
  })

  it('opens a focused details panel with explicit missing fields and restores focus on close', async () => {
    await renderOctober()
    const trigger = screen.getByRole('button', { name: 'Ver detalles' })
    fireEvent.click(trigger)
    const panel = screen.getByRole('region', { name: 'Detalles de la cita' })
    expect(panel.parentElement).toBe(document.body)
    expect(within(panel).getByRole('region', { name: 'Información clínica de la cita' })).toBeInTheDocument()
    expect(within(panel).getByText('Paciente recibido')).toBeInTheDocument()
    expect(within(panel).getByText('Código: 001')).toBeInTheDocument()
    expect(within(panel).getByText('Control recibido')).toBeInTheDocument()
    expect(within(panel).getAllByText('Sin datos registrados')).toHaveLength(3)
    expect(within(panel).getByRole('button', { name: 'Atender cita' })).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: /datos clínicos/ })).not.toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Cerrar detalles' })).toHaveFocus()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('region', { name: 'Detalles de la cita' })).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('keeps the panel visible during its exit transition before restoring focus', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    await renderOctober()
    const trigger = screen.getByRole('button', { name: 'Ver detalles' })
    fireEvent.click(trigger)
    fireEvent.click(within(screen.getByRole('region', { name: 'Detalles de la cita' })).getByRole('button', { name: 'Cerrar detalles' }))
    expect(screen.getByRole('region', { name: 'Detalles de la cita' })).toHaveAttribute('data-exiting', 'true')
    expect(trigger).not.toHaveFocus()
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Detalles de la cita' })).not.toBeInTheDocument())
    expect(trigger).toHaveFocus()
  })

  it('keeps the selected panel and list position after saving clinical data', async () => {
    mockListingOnce([doneMedical]).mockImplementationOnce(listingOf([{ ...doneMedical, diagnostico: 'Nuevo diagnóstico', tratamiento: 'Nuevo tratamiento' }]))
    vi.mocked(registerClinicalData).mockResolvedValue('Datos clínicos guardados.')
    await renderOctober('completada')
    const list = screen.getByRole('list', { name: 'Listado de citas' })
    list.scrollTop = 120
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalles' }))
    fireEvent.click(screen.getByRole('button', { name: 'Editar datos clínicos' }))
    const dialog = screen.getByRole('dialog', { name: 'Editar datos clínicos' })
    fireEvent.change(within(dialog).getByLabelText('Diagnóstico * (obligatorio)'), { target: { value: 'Nuevo diagnóstico' } })
    fireEvent.change(within(dialog).getByLabelText('Tratamiento * (obligatorio)'), { target: { value: 'Nuevo tratamiento' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const panel = screen.getByRole('region', { name: 'Detalles de la cita' })
    expect(within(panel).getByText('Nuevo diagnóstico')).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Cerrar detalles' })).toHaveFocus()
    expect(screen.getByRole('list', { name: 'Listado de citas' })).toBe(list)
    expect(list.scrollTop).toBe(120)
  })

  it('keeps the panel and restores its action focus after cancelling an edit', async () => {
    mockListing([doneMedical])
    await renderOctober('completada')
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalles' }))
    const action = screen.getByRole('button', { name: 'Editar datos clínicos' })
    fireEvent.click(action)
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Editar datos clínicos' })).getByRole('button', { name: 'Cancelar' }))
    expect(screen.getByRole('region', { name: 'Detalles de la cita' })).toBeInTheDocument()
    expect(action).toHaveFocus()
  })

  it('returns focus to the card when cancelling an edit opened from its menu', async () => {
    await renderOctober()
    const menuButton = screen.getByRole('button', { name: 'Opciones de cita para Paciente recibido' })
    fireEvent.click(menuButton)
    fireEvent.click(screen.getByRole('button', { name: 'Editar cita' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Editar cita médica' })).getByRole('button', { name: 'Cancelar' }))
    expect(menuButton).toHaveFocus()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows the permitted primary action for complete clinical data and completed appointments', async () => {
    mockListing([readyMedical, { ...readyMedical, id: 'completed-1', estado: 'completada' }])
    await renderOctober()
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalles' }))
    expect(within(screen.getByRole('region', { name: 'Detalles de la cita' })).getByRole('button', { name: 'Atender cita' })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Detalles de la cita' })).queryByRole('button', { name: 'Editar datos clínicos' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Completadas 1' }))
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Detalles de la cita' })).not.toBeInTheDocument())
    fireEvent.click(await screen.findByRole('button', { name: 'Ver detalles' }))
    const panel = screen.getByRole('region', { name: 'Detalles de la cita' })
    expect(within(panel).getByRole('button', { name: 'Editar datos clínicos' })).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'Cancelar cita' })).not.toBeInTheDocument()
  })

  it('keeps the patient context and preloaded values in the clinical form', async () => {
    mockListing([{ ...readyMedical, estado: 'completada' }])
    await renderOctober('completada')
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalles' }))
    fireEvent.click(screen.getByRole('button', { name: 'Editar datos clínicos' }))
    const dialog = screen.getByRole('dialog', { name: 'Editar datos clínicos' })
    expect(within(dialog).getByText('Paciente recibido')).toBeInTheDocument()
    expect(within(dialog).getByText(/Código: 001/)).toBeInTheDocument()
    expect(within(dialog).getByText(/5 de octubre de 2026/)).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Diagnóstico * (obligatorio)')).toHaveValue('Diagnóstico previo')
    expect(within(dialog).getByLabelText('Tratamiento * (obligatorio)')).toHaveValue('Tratamiento previo')
    expect(within(dialog).getByRole('button', { name: 'Guardar cambios' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toBeInTheDocument()
  })

  it('does not offer clinical changes for cancelled appointments', async () => {
    mockListing([{ ...medical, estado: 'cancelada' }])
    await renderOctober('cancelada')
    expect(screen.queryByRole('button', { name: /datos clínicos/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancelar cita' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Completar cita' })).not.toBeInTheDocument()
  })

  it('shows backend 409 when completion lacks clinical data', async () => {
    vi.mocked(attendAppointment).mockRejectedValue({ isAxiosError: true, response: { status: 409, data: { message: 'Debes registrar el diagnóstico y tratamiento antes de completar la cita.' } } })
    mockListing([readyMedical])
    await renderOctober()
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalles' }))
    fireEvent.click(screen.getByRole('button', { name: 'Atender cita' }))
    const dialog = screen.getByRole('dialog', { name: 'Atender cita' })
    fireEvent.change(within(dialog).getByLabelText('Actividad realizada'), { target: { value: 'Limpieza dental' } })
    fireEvent.change(within(dialog).getByLabelText('Precio'), { target: { value: '35.50' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Completar cita' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Debes registrar el diagnóstico y tratamiento antes de completar la cita.')
  })

  it('keeps the completion form open when Laravel rejects the activity or price', async () => {
    vi.mocked(attendAppointment).mockRejectedValue({ isAxiosError: true, response: { status: 422, data: { message: 'El precio no es válido.' } } })
    mockListing([readyMedical])
    await renderOctober()
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalles' }))
    fireEvent.click(screen.getByRole('button', { name: 'Atender cita' }))
    const dialog = screen.getByRole('dialog', { name: 'Atender cita' })
    fireEvent.change(within(dialog).getByLabelText('Actividad realizada'), { target: { value: 'Control' } })
    fireEvent.change(within(dialog).getByLabelText('Precio'), { target: { value: '0' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Completar cita' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('El precio no es válido.')
    expect(attendAppointment).toHaveBeenCalledExactlyOnceWith('medical-1', { ...previousClinical, servicio_id: null, actividad: 'Control', precio: 0 })
    expect(dialog).toBeInTheDocument()
  })

  it.each([[404, 'Cita no encontrada.'], [409, 'La cita todavía no ha sido programada.'], [422, 'Los datos clínicos no son válidos.']] as const)('shows backend %i from clinical registration', async (status, message) => {
    vi.mocked(registerClinicalData).mockRejectedValueOnce({ isAxiosError: true, response: { status, data: { message } } })
    mockListing([doneMedical])
    await renderOctober('completada')
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalles' }))
    fireEvent.click(screen.getByRole('button', { name: 'Editar datos clínicos' }))
    const dialog = screen.getByRole('dialog', { name: 'Editar datos clínicos' })
    fireEvent.change(within(dialog).getByLabelText('Diagnóstico * (obligatorio)'), { target: { value: 'Diagnóstico' } })
    fireEvent.change(within(dialog).getByLabelText('Tratamiento * (obligatorio)'), { target: { value: 'Tratamiento' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar cambios' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(message)
  })

  it.each([[{ isAxiosError: true }, 'No fue posible comunicarse con el servidor.'], [new Error('Respuesta inválida'), 'No fue posible completar la operación. Inténtalo de nuevo.']] as const)('keeps the clinical form open on %s', async (cause, message) => {
    vi.mocked(registerClinicalData).mockRejectedValueOnce(cause)
    mockListing([doneMedical])
    await renderOctober('completada')
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalles' }))
    fireEvent.click(screen.getByRole('button', { name: 'Editar datos clínicos' }))
    const dialog = screen.getByRole('dialog', { name: 'Editar datos clínicos' })
    fireEvent.change(within(dialog).getByLabelText('Diagnóstico * (obligatorio)'), { target: { value: 'Diagnóstico' } })
    fireEvent.change(within(dialog).getByLabelText('Tratamiento * (obligatorio)'), { target: { value: 'Tratamiento' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar cambios' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(message)
    expect(dialog).toBeInTheDocument()
  })

  it('blocks repeated clinical mutation while the first request is pending', async () => {
    let resolveMutation: (message: string) => void = () => {}
    vi.mocked(registerClinicalData).mockImplementation(() => new Promise((resolve) => { resolveMutation = resolve }))
    mockListing([doneMedical])
    await renderOctober('completada')
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalles' }))
    fireEvent.click(screen.getByRole('button', { name: 'Editar datos clínicos' }))
    const dialog = screen.getByRole('dialog', { name: 'Editar datos clínicos' })
    fireEvent.change(within(dialog).getByLabelText('Diagnóstico * (obligatorio)'), { target: { value: 'Diagnóstico' } })
    fireEvent.change(within(dialog).getByLabelText('Tratamiento * (obligatorio)'), { target: { value: 'Tratamiento' } })
    const form = within(dialog).getByRole('form', { name: 'Datos clínicos de la cita' })
    fireEvent.submit(form)
    fireEvent.submit(form)
    expect(registerClinicalData).toHaveBeenCalledTimes(1)
    expect(within(dialog).getByRole('button', { name: 'Guardando…' })).toBeDisabled()
    resolveMutation('Datos clínicos registrados correctamente.')
    await waitFor(() => expect(getMedicalAppointments).toHaveBeenCalledTimes(2))
  })

  it('attends a scheduled appointment in one step: clinical data and charge in a single request', async () => {
    vi.mocked(attendAppointment).mockResolvedValue('Cita atendida y completada correctamente.')
    await renderOctober()
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalles' }))
    fireEvent.click(screen.getByRole('button', { name: 'Atender cita' }))
    const dialog = screen.getByRole('dialog', { name: 'Atender cita' })
    fireEvent.change(within(dialog).getByLabelText('Actividad realizada'), { target: { value: 'Consulta' } })
    fireEvent.change(within(dialog).getByLabelText('Precio'), { target: { value: '20' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Completar cita' }))
    expect(within(dialog).getByRole('alert')).toHaveTextContent('El diagnóstico y el tratamiento son obligatorios.')
    expect(attendAppointment).not.toHaveBeenCalled()
    fireEvent.change(within(dialog).getByLabelText('Diagnóstico *'), { target: { value: 'Caries' } })
    fireEvent.change(within(dialog).getByLabelText('Tratamiento *'), { target: { value: 'Resina' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Completar cita' }))
    await waitFor(() => expect(attendAppointment).toHaveBeenCalledExactlyOnceWith('medical-1', { diagnostico: 'Caries', tratamiento: 'Resina', observacion: null, servicio_id: null, actividad: 'Consulta', precio: 20 }))
    expect(registerClinicalData).not.toHaveBeenCalled()
    expect(completeAppointment).not.toHaveBeenCalled()
    expect(await screen.findByText('Cita atendida y completada correctamente.')).toBeInTheDocument()
  })

  it('prefills the activity and price from the service linked to the appointment', async () => {
    vi.mocked(getActiveServices).mockResolvedValue([cleaning])
    vi.mocked(attendAppointment).mockResolvedValue('Cita atendida y completada correctamente.')
    mockListing([{ ...readyMedical, servicio_id: 'service-1', servicio: { id: 'service-1', nombre: 'Limpieza dental', precio: '35.00', duracion_minutos: 45 } }])
    await renderOctober()
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalles' }))
    fireEvent.click(screen.getByRole('button', { name: 'Atender cita' }))
    const dialog = screen.getByRole('dialog', { name: 'Atender cita' })
    expect(within(dialog).getByLabelText('Actividad realizada')).toHaveValue('Limpieza dental')
    expect(within(dialog).getByLabelText('Precio')).toHaveValue(35)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Completar cita' }))
    await waitFor(() => expect(attendAppointment).toHaveBeenCalledExactlyOnceWith('medical-1', { ...previousClinical, servicio_id: 'service-1', actividad: 'Limpieza dental', precio: 35 }))
  })

  it('fills the activity and price when a service is chosen while attending', async () => {
    vi.mocked(getActiveServices).mockResolvedValue([cleaning])
    mockListing([readyMedical])
    await renderOctober()
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalles' }))
    fireEvent.click(screen.getByRole('button', { name: 'Atender cita' }))
    const dialog = screen.getByRole('dialog', { name: 'Atender cita' })
    fireEvent.change(await within(dialog).findByLabelText(/^Servicio/), { target: { value: 'service-1' } })
    expect(within(dialog).getByLabelText('Actividad realizada')).toHaveValue('Limpieza dental')
    expect(within(dialog).getByLabelText('Precio')).toHaveValue(35)
  })

  it('opens the details of the appointment received from the agenda or the dashboard', async () => {
    render(<AuthContext.Provider value={{ status: 'authenticated', user: { id: 'staff-1', name: 'Doctora', username: 'doctora', role: 'doctora', paciente_id: null, activo: true }, sessionError: null, login: async () => {}, logout: async () => {} }}><MemoryRouter initialEntries={[{ pathname: '/citas-medicas', state: { cita: { id: medical.id, fecha: medical.fecha } } }]}><MedicalAppointmentsPage/></MemoryRouter></AuthContext.Provider>)
    const panel = await screen.findByRole('region', { name: 'Detalles de la cita' })
    expect(within(panel).getByRole('button', { name: 'Atender cita' })).toBeInTheDocument()
    const [year, month] = String(medical.fecha).split('-').map(Number)
    expect(getMedicalAppointments).toHaveBeenCalledWith(expect.objectContaining({ mes: month, anio: year }), expect.anything())
  })
})
