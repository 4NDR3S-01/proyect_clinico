import { z } from 'zod'
import { apiClient } from '../../services/apiClient'

export type ChangeOwnPasswordValues = {
  password_actual: string
  password: string
  password_confirmation: string
}

const responseSchema = z.object({ message: z.string() })

export const OWN_PASSWORD_SUCCESS = 'Contraseña cambiada correctamente. Se cerraron tus otras sesiones.'

/**
 * PUT /perfil/password (cualquier usuario autenticado). El backend pide la contraseña
 * actual, conserva esta sesión y cierra las demás del mismo usuario.
 */
export async function changeOwnPassword(values: ChangeOwnPasswordValues): Promise<string> {
  const { data } = await apiClient.put<unknown>('/perfil/password', values)
  const parsed = responseSchema.safeParse(data)
  return parsed.success && parsed.data.message.trim() ? parsed.data.message : OWN_PASSWORD_SUCCESS
}
