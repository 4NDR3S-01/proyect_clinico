import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { AppRouter } from '../../app/AppRouter'
import { AUTH_UNAUTHORIZED_EVENT } from '../../services/apiClient'
import { AuthProvider } from './AuthProvider'
import * as authService from './authService'
import { setAccessToken } from './authStorage'
import type { AuthUser } from './authService'

vi.mock('./authService', () => ({ login: vi.fn(), getCurrentUser: vi.fn(), logout: vi.fn() }))

const doctora: AuthUser = { id: 'doctora-id', name: 'Doctora QA', username: 'doctora', role: 'doctora', paciente_id: null, activo: true }
const asistente: AuthUser = { id: 'asistente-id', name: 'Asistente QA', username: 'asistente', role: 'asistente', paciente_id: null, activo: true }
const loginResponse = (user: AuthUser) => ({ message: 'OK', token_type: 'Bearer' as const, access_token: `token-${user.id}`, user })

function LocationProbe() {
  const location = useLocation()
  return <output data-testid="location">{location.pathname}{location.search}{location.hash}</output>
}

function renderApp(path: string) {
  render(<MemoryRouter initialEntries={[path]}><AuthProvider><AppRouter/><LocationProbe/></AuthProvider></MemoryRouter>)
}

async function signIn() {
  fireEvent.change(await screen.findByLabelText('Usuario o cédula'), { target: { value: 'usuario-qa' } })
  fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'clave-ficticia-123' } })
  fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
}

beforeEach(() => {
  sessionStorage.clear()
  vi.resetAllMocks()
})

describe('FUN-04 · sesión expirada', () => {
  it('shows the expired-session message on /acceso and returns to the previous route after signing in again', async () => {
    setAccessToken('token-valido')
    vi.mocked(authService.getCurrentUser).mockResolvedValue(doctora)
    renderApp('/caja?periodo=mes#movimientos')
    expect(await screen.findByRole('navigation', { name: 'Navegación principal' })).toBeInTheDocument()

    act(() => window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT)))

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/acceso$/))
    expect(screen.getByRole('alert')).toHaveTextContent('Tu sesión expiró. Inicia sesión nuevamente.')

    vi.mocked(authService.login).mockResolvedValue(loginResponse(doctora))
    await signIn()
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/caja?periodo=mes#movimientos'))
  })

  it('respects permissions: a different role without access lands on the Dashboard', async () => {
    setAccessToken('token-valido')
    vi.mocked(authService.getCurrentUser).mockResolvedValue(doctora)
    renderApp('/caja')
    expect(await screen.findByRole('navigation', { name: 'Navegación principal' })).toBeInTheDocument()
    act(() => window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT)))
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/acceso$/))

    vi.mocked(authService.login).mockResolvedValue(loginResponse(asistente))
    await signIn()
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/))
    expect(screen.queryByRole('heading', { name: 'Acceso no autorizado' })).not.toBeInTheDocument()
  })

  it('treats a stored token rejected with 401 on reload as an expired session', async () => {
    setAccessToken('token-revocado')
    vi.mocked(authService.getCurrentUser).mockRejectedValue({ isAxiosError: true, response: { status: 401 } })
    renderApp('/pacientes?buscar=Demo')

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/acceso$/))
    expect(screen.getByRole('alert')).toHaveTextContent('Tu sesión expiró')

    vi.mocked(authService.login).mockResolvedValue(loginResponse(asistente))
    await signIn()
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/pacientes?buscar=Demo'))
  })

  it('keeps guests without an expired session on the public presentation', async () => {
    renderApp('/caja')
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/inicio$/))
    expect(screen.queryByText('Tu sesión expiró. Inicia sesión nuevamente.')).not.toBeInTheDocument()
  })
})

describe('FUN-11 · foco tras un inicio de sesión fallido', () => {
  it.each([
    ['credenciales incorrectas', { isAxiosError: true, response: { status: 422, data: { message: 'El usuario o la contraseña son incorrectos.' } } }, 'El usuario o la contraseña son incorrectos.'],
    ['servidor sin respuesta', { isAxiosError: true, code: 'ERR_NETWORK' }, 'No fue posible comunicarse con el servidor. Inténtalo de nuevo.'],
    ['tiempo agotado', { isAxiosError: true, code: 'ETIMEDOUT' }, 'El servidor tardó demasiado en responder. Inténtalo de nuevo.'],
  ])('returns focus to the password field (%s)', async (_case, failure, message) => {
    vi.mocked(authService.login).mockRejectedValue(failure)
    renderApp('/acceso')
    await signIn()

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    await waitFor(() => expect(screen.getByLabelText('Contraseña')).toHaveFocus())
    expect(document.activeElement).not.toBe(document.body)
  })
})

describe('A11Y-01 · etiqueta en el nombre del menú de perfil', () => {
  it('includes the visible name and role in the accessible name', async () => {
    setAccessToken('token-valido')
    vi.mocked(authService.getCurrentUser).mockResolvedValue(doctora)
    renderApp('/')
    const trigger = await screen.findByRole('button', { name: /abrir menú de perfil/i })
    // El nombre se calcula del contenido: incluye el nombre y el rol visibles (WCAG 2.5.3), sin aria-label divergente.
    expect(trigger).not.toHaveAttribute('aria-label')
    expect(trigger).toHaveAccessibleName(/Doctora QA.*Doctora.*abrir menú de perfil$/)
    expect(trigger).toHaveTextContent('Doctora QA')
  })
})
