/** Campos de los formularios de asistente que pueden recibir errores 422 del servidor. */
export const assistantFormFields = ['name', 'email', 'username', 'password'] as const
export const assistantPasswordFields = ['password', 'password_confirmation'] as const
