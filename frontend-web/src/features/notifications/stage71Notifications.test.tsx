import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { AxiosError, AxiosHeaders } from 'axios'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiClient } from '../../services/apiClient'
import { beginClinicalSession } from '../../services/clinicalQuery'
import { NotificationBell } from './NotificationBell'
import { getClinicNotifications, markNotificationRead, NOTIFICATIONS_POLL_MS, notificationTime } from './notificationService'

// Etapa 7.1 · notificaciones clínicas del backend 3a383c2: GET /notificaciones { data, no_leidas } y PUT /{id}/leida.
const unread = { id: '9f1c2c4e-0000-4000-8000-000000000001', paciente_id: 'p-1', cita_id: 'cita-1', evento_id: null, tipo: 'solicitud_cita', titulo: 'Nueva solicitud de cita', mensaje: 'Paciente de prueba solicitó una cita.', leida_en: null, created_at: '2026-12-03T15:00:00.000000Z' }
const read = { ...unread, id: '9f1c2c4e-0000-4000-8000-000000000002', cita_id: null, titulo: 'Aviso leído', leida_en: '2026-12-03T15:10:00.000000Z' }
const httpError = (status: number) => new AxiosError('error', String(status), undefined, undefined, { status, statusText: '', data: {}, headers: {}, config: { headers: new AxiosHeaders() } })

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers() })

describe('Etapa 7.1 · notificationService', () => {
  it('valida el listado y usa el contador del servidor', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { data: [unread, read], no_leidas: 7 } })
    const result = await getClinicNotifications()
    expect(get).toHaveBeenCalledWith('/notificaciones', undefined)
    expect(result.no_leidas).toBe(7)
    expect(result.data).toHaveLength(2)
  })
  it('rechaza respuestas sin el contrato esperado en lugar de inventar un contador', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { data: [unread] } })
    await expect(getClinicNotifications()).rejects.toThrow()
  })
  it('marca como leída con PUT /notificaciones/{id}/leida y comprueba que responde la misma notificación', async () => {
    const put = vi.spyOn(apiClient, 'put').mockResolvedValueOnce({ data: { data: { ...unread, leida_en: '2026-12-03T15:20:00Z' } } }).mockResolvedValueOnce({ data: { data: read } })
    expect((await markNotificationRead(unread.id)).leida_en).not.toBeNull()
    expect(put).toHaveBeenCalledWith(`/notificaciones/${unread.id}/leida`)
    await expect(markNotificationRead(unread.id)).rejects.toThrow()
  })
  it('formatea tiempos relativos y la fecha completa en la zona del consultorio', () => {
    const now = new Date('2026-12-03T15:30:00Z')
    expect(notificationTime('2026-12-03T15:29:40Z', now).label).toBe('hace un momento')
    expect(notificationTime('2026-12-03T15:00:00Z', now).label).toBe('hace 30 minutos')
    expect(notificationTime('2026-12-03T15:00:00Z', now).full).toContain('10:00')
    expect(notificationTime('no-es-fecha', now).label).toBe('Fecha no disponible')
  })
})

function LocationProbe() {
  const location = useLocation()
  return <p data-testid="destino">{location.pathname}|{JSON.stringify(location.state)}</p>
}
function renderBell() {
  return render(<MemoryRouter initialEntries={['/dashboard']}><NotificationBell/><Routes><Route element={<LocationProbe/>} path="*"/></Routes></MemoryRouter>)
}

describe('Etapa 7.1 · campana de notificaciones', () => {
  beforeEach(() => { vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { data: [unread, read], no_leidas: 1 } }) })

  it('muestra el contador accesible y lista las notificaciones con su estado', async () => {
    renderBell()
    const trigger = await screen.findByRole('button', { name: 'Notificaciones, 1 sin leer' })
    expect(trigger).toHaveTextContent('1')
    fireEvent.click(trigger)
    const panel = screen.getByRole('dialog', { name: 'Notificaciones clínicas' })
    const items = within(panel).getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('Nueva solicitud de cita (sin leer)')
    expect(items[1]).not.toHaveTextContent('(sin leer)')
    expect(within(items[1]).queryByRole('button', { name: 'Marcar como leída' })).toBeNull()
    expect(within(panel).queryByRole('button', { name: /todas|eliminar|borrar/i })).toBeNull()
  })

  it('marca una notificación como leída y vuelve a consultar el servidor', async () => {
    const get = vi.mocked(apiClient.get)
    const put = vi.spyOn(apiClient, 'put').mockResolvedValue({ data: { data: { ...unread, leida_en: '2026-12-03T15:20:00Z' } } })
    renderBell()
    fireEvent.click(await screen.findByRole('button', { name: 'Notificaciones, 1 sin leer' }))
    get.mockResolvedValue({ data: { data: [{ ...unread, leida_en: '2026-12-03T15:20:00Z' }, read], no_leidas: 0 } })
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como leída' }))
    await waitFor(() => expect(put).toHaveBeenCalledExactlyOnceWith(`/notificaciones/${unread.id}/leida`))
    expect(await screen.findByRole('button', { name: 'Notificaciones, ninguna sin leer' })).toBeInTheDocument()
  })

  it('explica un 404 (notificación borrada porque el paciente canceló) y actualiza la lista', async () => {
    vi.spyOn(apiClient, 'put').mockRejectedValue(httpError(404))
    renderBell()
    fireEvent.click(await screen.findByRole('button', { name: 'Notificaciones, 1 sin leer' }))
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como leída' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('La notificación ya no existe')
  })

  it('«Abrir solicitud» marca como leída y lleva a Citas médicas con la solicitud indicada', async () => {
    vi.spyOn(apiClient, 'put').mockResolvedValue({ data: { data: { ...unread, leida_en: '2026-12-03T15:20:00Z' } } })
    renderBell()
    fireEvent.click(await screen.findByRole('button', { name: 'Notificaciones, 1 sin leer' }))
    fireEvent.click(screen.getByRole('button', { name: 'Abrir solicitud' }))
    await waitFor(() => expect(screen.getByTestId('destino')).toHaveTextContent('/citas-medicas|{"solicitud":"cita-1"}'))
    expect(screen.queryByRole('dialog', { name: 'Notificaciones clínicas' })).toBeNull()
  })

  it('Escape cierra el panel y devuelve el foco a la campana', async () => {
    renderBell()
    const trigger = await screen.findByRole('button', { name: 'Notificaciones, 1 sin leer' })
    fireEvent.click(trigger)
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Notificaciones clínicas' }), { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(trigger).toHaveFocus()
  })

  it('muestra el error sin inventar un contador y permite reintentar', async () => {
    vi.mocked(apiClient.get).mockRejectedValue(new AxiosError('Network Error', 'ERR_NETWORK'))
    renderBell()
    const trigger = screen.getByRole('button', { name: 'Notificaciones' })
    fireEvent.click(trigger)
    expect(await screen.findByRole('alert')).toHaveTextContent('Sin conexión con el servidor.')
    expect(trigger.querySelector('.notification-badge')).toBeNull()
    vi.mocked(apiClient.get).mockResolvedValue({ data: { data: [], no_leidas: 0 } })
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('No hay notificaciones.')).toBeInTheDocument()
  })

  it('al cerrar sesión o cambiar de usuario no conserva el contador anterior, y un 401 no muestra datos previos', async () => {
    const { unmount } = renderBell()
    expect(await screen.findByRole('button', { name: 'Notificaciones, 1 sin leer' })).toBeInTheDocument()
    unmount()
    beginClinicalSession({ id: 'otra-cuenta', role: 'asistente' })
    vi.mocked(apiClient.get).mockRejectedValue(httpError(401))
    renderBell()
    await waitFor(() => expect(vi.mocked(apiClient.get).mock.calls.length).toBeGreaterThanOrEqual(2))
    const trigger = screen.getByRole('button', { name: 'Notificaciones' })
    expect(trigger.querySelector('.notification-badge')).toBeNull()
  })

  it('consulta de forma periódica moderada (60 s) mientras la página está visible', async () => {
    expect(NOTIFICATIONS_POLL_MS).toBe(60_000)
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const get = vi.mocked(apiClient.get)
    renderBell()
    await waitFor(() => expect(get).toHaveBeenCalledTimes(1))
    await vi.advanceTimersByTimeAsync(NOTIFICATIONS_POLL_MS + 100)
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2))
  })
})
