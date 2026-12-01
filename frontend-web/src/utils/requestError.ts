import { isAxiosError } from 'axios'

export const CONNECTION_ERROR_MESSAGE = 'No fue posible comunicarse con el servidor.'
export const TIMEOUT_ERROR_MESSAGE = 'El servidor tardó demasiado en responder.'

/** Mensaje para errores sin respuesta del servidor (red o tiempo de espera agotado). */
export function connectionErrorMessage(error: unknown): string {
  return isAxiosError(error) && error.code === 'ETIMEDOUT' ? TIMEOUT_ERROR_MESSAGE : CONNECTION_ERROR_MESSAGE
}

/** Mensaje para el usuario: el del servidor si lo envía, o uno genérico. */
export function requestError(error: unknown, fallback: string): string {
  if (isAxiosError(error)) {
    if (!error.response) return connectionErrorMessage(error)
    const message = (error.response.data as { message?: unknown } | undefined)?.message
    if (typeof message === 'string' && message.trim()) return message
  }
  return fallback
}
