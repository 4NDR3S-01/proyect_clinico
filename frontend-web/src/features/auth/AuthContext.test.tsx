import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { AppRouter } from '../../app/AppRouter'
import { AUTH_UNAUTHORIZED_EVENT } from '../../services/apiClient'
import { AuthProvider } from './AuthProvider'
import { useAuth } from './authContext'
import * as authService from './authService'
import { getAccessToken, setAccessToken } from './authStorage'
import type { AuthUser } from './authService'

vi.mock('./authService', () => ({ login: vi.fn(), getCurrentUser: vi.fn(), logout: vi.fn() }))

const confirmedUser: AuthUser = { id: 'user-id', name: 'Doctora', username: 'doctora', role: 'doctora', paciente_id: null, activo: true }

function SessionProbe() {
  const { status, user, sessionError, login, logout } = useAuth()
  return <>
    <span data-testid="auth-status">{status}</span>
    <span data-testid="auth-user">{user ? `${user.role}:${user.paciente_id ?? 'null'}:${user.activo}` : 'none'}</span>
    {sessionError ? <span role="alert">{sessionError}</span> : null}
    <button onClick={() => { void login({ username: '1234567890', password: 'valid-password-123' }) }}>Login</button>
    <button onClick={() => { void logout() }}>Logout</button>
  </>
}

// El Dashboard es una ruta lazy(): su primera importación transforma en frío todo su grafo de módulos (Vite),
// lo que con la máquina cargada superaba el plazo de findBy y de la propia prueba. Es preparación, no
// comportamiento: se precarga aquí, con su propio plazo, y las pruebas miden solo la navegación.
beforeAll(async () => { await import('../dashboard/DashboardPage') }, 30_000)

beforeEach(() => {
  sessionStorage.clear()
  vi.resetAllMocks()
})

describe('AuthProvider', () => {
  it('does not restore a login response after local logout', async () => {
    let resolveLogin!: (response: Awaited<ReturnType<typeof authService.login>>) => void
    vi.mocked(authService.login).mockReturnValue(new Promise((resolve) => { resolveLogin = resolve }))
    vi.mocked(authService.logout).mockResolvedValue()
    render(<AuthProvider><SessionProbe/></AuthProvider>)
    fireEvent.click(screen.getByRole('button', { name: 'Login' }))
    fireEvent.click(screen.getByRole('button', { name: 'Logout' }))
    await act(async () => { resolveLogin({ message: 'OK', token_type: 'Bearer', access_token: 'late-token', user: confirmedUser }) })
    expect(screen.getByTestId('auth-status')).toHaveTextContent('guest')
    expect(getAccessToken()).toBeNull()
  })

  it('does not clear a new account when an earlier logout finishes', async () => {
    let resolveLogout!: () => void
    vi.mocked(authService.logout).mockReturnValue(new Promise((resolve) => { resolveLogout = resolve }))
    vi.mocked(authService.login).mockResolvedValue({ message: 'OK', token_type: 'Bearer', access_token: 'new-token', user: confirmedUser })
    render(<AuthProvider><SessionProbe/></AuthProvider>)
    fireEvent.click(screen.getByRole('button', { name: 'Logout' }))
    fireEvent.click(screen.getByRole('button', { name: 'Login' }))
    expect(await screen.findByText('authenticated')).toBeInTheDocument()
    await act(async () => { resolveLogout() })
    expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated')
    expect(getAccessToken()).toBe('new-token')
  })

  it('restores a patient without exposing the administrative shell and allows real logout', async () => {
    setAccessToken('token-existente')
    vi.mocked(authService.getCurrentUser).mockResolvedValue({ ...confirmedUser, role: 'paciente', paciente_id: 'patient-id' })
    vi.mocked(authService.logout).mockResolvedValue()
    render(<MemoryRouter initialEntries={['/agenda']}><AuthProvider><AppRouter/></AuthProvider></MemoryRouter>)
    expect(await screen.findByRole('heading', { name: 'Este portal está disponible para el personal de la clínica.' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    expect(await screen.findByRole('heading', { name: 'Tu salud dental merece una atención cercana.' })).toBeInTheDocument()
    expect(authService.logout).toHaveBeenCalledOnce()
    expect(getAccessToken()).toBeNull()
  })
  it('moves from login to the protected area after a successful response', async () => {
    vi.mocked(authService.login).mockResolvedValue({ message: 'Inicio de sesión correcto.', token_type: 'Bearer', access_token: 'token-confirmado', user: confirmedUser })
    render(<MemoryRouter initialEntries={['/acceso']}><AuthProvider><AppRouter/></AuthProvider></MemoryRouter>)

    fireEvent.change(await screen.findByLabelText('Usuario o cédula'), { target: { value: '1234567890' } })
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'valid-password-123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }))

    expect(await screen.findByRole('heading', { name: 'Bienvenida, Doctora' })).toBeInTheDocument()
    expect(getAccessToken()).toBe('token-confirmado')
  })

  it('stores a successful login token and keeps the user in React state', async () => {
    vi.mocked(authService.login).mockResolvedValue({ message: 'Inicio de sesión correcto.', token_type: 'Bearer', access_token: 'token-confirmado', user: confirmedUser })
    render(<AuthProvider><SessionProbe/></AuthProvider>)

    expect(await screen.findByText('guest')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Login' }))

    expect(await screen.findByText('authenticated')).toBeInTheDocument()
    expect(getAccessToken()).toBe('token-confirmado')
    expect(sessionStorage.length).toBe(1)
    expect(screen.getByTestId('auth-user')).toHaveTextContent('doctora:null:true')
    expect([...Array(sessionStorage.length)].map((_, index) => sessionStorage.key(index))).toEqual(['clinic.access_token'])
    expect(vi.mocked(authService.login)).toHaveBeenCalledWith({ username: '1234567890', password: 'valid-password-123' })
  })

  it('restores an existing session through GET /user without exposing protected content while loading', async () => {
    setAccessToken('token-existente')
    let resolveUser!: (user: AuthUser) => void
    vi.mocked(authService.getCurrentUser).mockReturnValue(new Promise((resolve) => { resolveUser = resolve }))
    render(<AuthProvider><SessionProbe/></AuthProvider>)

    expect(screen.getByTestId('auth-status')).toHaveTextContent('loading')
    await act(async () => { resolveUser(confirmedUser) })

    expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated')
    expect(screen.getByTestId('auth-user')).toHaveTextContent('doctora:null:true')
    expect(vi.mocked(authService.getCurrentUser)).toHaveBeenCalledOnce()
  })

  it('clears an existing token when GET /user returns 401', async () => {
    setAccessToken('token-vencido')
    vi.mocked(authService.getCurrentUser).mockRejectedValue({ isAxiosError: true, response: { status: 401 } })
    render(<AuthProvider><SessionProbe/></AuthProvider>)

    expect(await screen.findByText('guest')).toBeInTheDocument()
    expect(getAccessToken()).toBeNull()
    expect(screen.getByTestId('auth-user')).toHaveTextContent('none')
  })

  it('drops to guest and explains a network failure during session restoration', async () => {
    setAccessToken('token-sin-verificar')
    vi.mocked(authService.getCurrentUser).mockRejectedValue(new Error('network'))
    render(<AuthProvider><SessionProbe/></AuthProvider>)

    expect(await screen.findByText('guest')).toBeInTheDocument()
    expect(getAccessToken()).toBeNull()
    expect(screen.getByRole('alert')).toHaveTextContent('No fue posible verificar la sesión')
  })

  it('clears local session even when the logout request fails', async () => {
    setAccessToken('token-existente')
    vi.mocked(authService.getCurrentUser).mockResolvedValue(confirmedUser)
    vi.mocked(authService.logout).mockRejectedValue(new Error('network'))
    render(<AuthProvider><SessionProbe/></AuthProvider>)

    expect(await screen.findByText('authenticated')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Logout' }))

    expect(await screen.findByText('guest')).toBeInTheDocument()
    expect(getAccessToken()).toBeNull()
    expect(screen.getByTestId('auth-user')).toHaveTextContent('none')
  })

  it('returns to the public presentation after logout even if the server request fails', async () => {
    setAccessToken('token-existente')
    vi.mocked(authService.getCurrentUser).mockResolvedValue(confirmedUser)
    vi.mocked(authService.logout).mockRejectedValue(new Error('network'))
    render(<MemoryRouter initialEntries={['/']}><AuthProvider><AppRouter/></AuthProvider></MemoryRouter>)

    expect(await screen.findByRole('heading', { name: 'Bienvenida, Doctora' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /abrir menú de perfil/i }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Cerrar sesión' }))

    expect(await screen.findByRole('heading', { name: 'Tu salud dental merece una atención cercana.' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Bienvenido de nuevo' })).not.toBeInTheDocument()
    expect(getAccessToken()).toBeNull()
  })

  it('clears the session when an authenticated request publishes a 401 event', async () => {
    setAccessToken('token-existente')
    vi.mocked(authService.getCurrentUser).mockResolvedValue(confirmedUser)
    render(<AuthProvider><SessionProbe/></AuthProvider>)

    expect(await screen.findByText('authenticated')).toBeInTheDocument()
    act(() => window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT)))

    expect(screen.getByTestId('auth-status')).toHaveTextContent('guest')
    expect(getAccessToken()).toBeNull()
  })
})
