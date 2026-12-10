import axios, { type AxiosError } from 'axios'
import { getAccessToken } from '../features/auth/authStorage'

export const AUTH_UNAUTHORIZED_EVENT = 'clinic:unauthorized'
export const AUTH_FORBIDDEN_EVENT = 'clinic:forbidden'

/** Límite general: una petición colgada no debe bloquear la interfaz indefinidamente. */
export const API_TIMEOUT_MS = 20_000
/** Subidas y descargas de archivos (evidencias de hasta 20 MB, fotos) en conexiones lentas. */
export const FILE_TRANSFER_TIMEOUT_MS = 120_000

/**
 * No hay reintentos automáticos: Axios no reintenta y TanStack Query está configurado con retry: false.
 * Repetir una escritura (POST/PUT/DELETE) sin confirmación podría duplicar registros clínicos o económicos.
 */
export function createApiClient(baseURL: string | undefined, readToken: () => string | null = getAccessToken) {
  const client = axios.create({
    baseURL: baseURL || undefined,
    headers: { Accept: 'application/json' },
    timeout: API_TIMEOUT_MS,
    // Distingue el tiempo agotado (ETIMEDOUT) de una cancelación (ECONNABORTED/ERR_CANCELED).
    transitional: { clarifyTimeoutError: true },
  })

  client.interceptors.request.use((config) => {
    const token = readToken()
    if (token) config.headers.set('Authorization', `Bearer ${token}`)
    else config.headers.delete('Authorization')
    return config
  })

  client.interceptors.response.use(
    (response) => response,
    (error: AxiosError) => {
      const token = readToken()
      const currentSession = !error.config || error.config.headers.get('Authorization') === (token ? `Bearer ${token}` : undefined)
      if (typeof window !== 'undefined' && currentSession) {
        if (error.response?.status === 401 && token) window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT))
        if (error.response?.status === 403) window.dispatchEvent(new Event(AUTH_FORBIDDEN_EVENT))
      }
      return Promise.reject(error)
    },
  )

  return client
}

export const apiClient = createApiClient(import.meta.env.VITE_API_BASE_URL)
