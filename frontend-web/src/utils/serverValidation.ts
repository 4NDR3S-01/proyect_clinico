import { isAxiosError } from 'axios'
import { useEffect } from 'react'
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'

/** Errores de validación de Laravel (HTTP 422) por campo: { cedula: 'Ya existe…' }. */
export type ServerFieldErrors = Readonly<Record<string, string>>

export const FIELD_ERRORS_SUMMARY = 'Revisa los campos marcados.'

// Nunca se muestran textos que parezcan detalles internos del servidor.
const UNSAFE_MESSAGE = /exception|stack|sqlstate|token|<\/?[a-z]/i

export function serverFieldErrors(error: unknown): ServerFieldErrors | null {
  if (!isAxiosError(error) || error.response?.status !== 422) return null
  const raw = (error.response.data as { errors?: unknown } | undefined)?.errors
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const result: Record<string, string> = {}
  for (const [field, value] of Object.entries(raw as Record<string, unknown>)) {
    const message = Array.isArray(value) ? value.find((item): item is string => typeof item === 'string' && item.trim() !== '') : typeof value === 'string' ? value : undefined
    if (message && message.length <= 300 && !UNSAFE_MESSAGE.test(message)) result[field] = message.trim()
  }
  return Object.keys(result).length ? result : null
}

/** true cuando todos los errores del servidor pueden mostrarse junto a un campo del formulario. */
export function coversAllFields(fieldErrors: ServerFieldErrors | null, fields: readonly string[]): boolean {
  return fieldErrors !== null && Object.keys(fieldErrors).every((field) => fields.includes(field))
}

/**
 * Marca en el formulario los campos rechazados por el servidor (aria-invalid y mensaje propio)
 * y lleva el foco al primero. `fields` debe ser una constante estable del módulo.
 */
export function useServerFieldErrors<T extends FieldValues>(fieldErrors: ServerFieldErrors | null | undefined, fields: readonly Path<T>[], setError: UseFormSetError<T>) {
  useEffect(() => {
    if (!fieldErrors) return
    fields.filter((name) => fieldErrors[name]).forEach((name, index) => {
      setError(name, { type: 'server', message: fieldErrors[name] }, { shouldFocus: index === 0 })
    })
  }, [fieldErrors, fields, setError])
}
