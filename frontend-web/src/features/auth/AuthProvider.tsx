import { isAxiosError } from 'axios'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AUTH_UNAUTHORIZED_EVENT } from '../../services/apiClient'
import { beginClinicalSession, clearClinicalQueries } from '../../services/clinicalQuery'
import { clearClinicalViewState } from '../../services/clinicalViewState'
import { getCurrentUser, login as requestLogin, logout as requestLogout } from './authService'
import { clearAccessToken, getAccessToken, setAccessToken } from './authStorage'
import { AuthContext, type AuthStatus } from './authContext'
import type { LoginValues } from './loginSchema'
import type { AuthUser } from './authService'

const SESSION_EXPIRED_MESSAGE = 'Tu sesión expiró. Inicia sesión nuevamente.'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>(() => getAccessToken() ? 'loading' : 'guest')
  const [user, setUser] = useState<AuthUser | null>(null)
  const [sessionError, setSessionError] = useState<string | null>(null)
  const operation = useRef(0)

  useEffect(() => {
    let active = true
    const token = getAccessToken()
    if (!token) return

    void getCurrentUser().then((currentUser) => {
      if (!active || getAccessToken() !== token) return
      beginClinicalSession(currentUser)
      clearClinicalViewState()
      setUser(currentUser)
      setStatus('authenticated')
    }).catch((error: unknown) => {
      if (!active || getAccessToken() !== token) return
      clearAccessToken()
      clearClinicalQueries()
      clearClinicalViewState()
      setUser(null)
      setStatus('guest')
      setSessionError(isAxiosError(error) && error.response?.status === 401
        ? SESSION_EXPIRED_MESSAGE
        : 'No fue posible verificar la sesión con el servidor. Inicia sesión de nuevo.')
    })

    return () => { active = false }
  }, [])

  useEffect(() => {
    const onUnauthorized = () => {
      operation.current++
      clearAccessToken()
      clearClinicalQueries()
      clearClinicalViewState()
      setUser(null)
      setStatus('guest')
      setSessionError(SESSION_EXPIRED_MESSAGE)
    }
    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, onUnauthorized)
    return () => window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, onUnauthorized)
  }, [])

  const login = async (values: LoginValues) => {
    const currentOperation = ++operation.current
    const response = await requestLogin(values)
    if (operation.current === currentOperation) acceptSession(response)
  }

  const acceptSession = (response: { access_token: string; user: AuthUser }) => {
    beginClinicalSession(response.user)
    clearClinicalViewState()
    setAccessToken(response.access_token)
    setUser(response.user)
    setSessionError(null)
    setStatus('authenticated')
  }

  const logout = async () => {
    const currentOperation = ++operation.current
    try {
      await requestLogout()
    } catch {
      // Local sign-out also applies when the server is unavailable.
    } finally {
      if (operation.current === currentOperation) {
        clearAccessToken()
        clearClinicalQueries()
        clearClinicalViewState()
        setUser(null)
        setSessionError(null)
        setStatus('guest')
      }
    }
  }

  return <AuthContext.Provider value={{ status, user, sessionError, login, logout }}>{children}</AuthContext.Provider>
}
