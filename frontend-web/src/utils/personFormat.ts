import type { UseFormRegisterReturn } from 'react-hook-form'

// Mismas reglas que el backend (App\Support\DatosPersona): nombres de 3 a 100 caracteres con mayúscula
// inicial en cada palabra ("Juan Mero"); cédula y teléfono de exactamente 10 dígitos.
export const NAME_MIN = 3
export const NAME_MAX = 100
export const DOCUMENT_DIGITS = 10

/** "juan MERO" → "Juan Mero". Conserva los espacios mientras se escribe; trimName los limpia al guardar. */
export function titleCaseName(value: string): string {
  return value.toLocaleLowerCase('es-EC').replace(/(^|[\s'-])(\p{L})/gu, (_match, before: string, letter: string) => before + letter.toLocaleUpperCase('es-EC'))
}

/** Buscadores: formato de nombre solo en las palabras sin números (códigos y cédulas quedan como se escriben). */
export function titleCaseSearch(value: string): string {
  return value.split(/(\s+)/).map((part) => /\d/.test(part) ? part : titleCaseName(part)).join('')
}

/** Quita espacios repetidos y a los lados, con el formato de nombre. */
export function trimName(value: string): string {
  return titleCaseName(value.trim().replace(/\s+/g, ' '))
}

/** Solo dígitos, como máximo 10 (cédula y teléfono). */
export function onlyDigits(value: string, max = DOCUMENT_DIGITS): string {
  return value.replace(/\D/g, '').slice(0, max)
}

/** Aplica el formato al valor del campo sin mover el cursor cuando el largo no cambia. */
export function applyFormat(input: HTMLInputElement, format: (value: string) => string): void {
  const next = format(input.value)
  if (next === input.value) return
  const { selectionStart, selectionEnd } = input
  const sameLength = next.length === input.value.length
  input.value = next
  if (sameLength && selectionStart !== null && selectionEnd !== null) input.setSelectionRange(selectionStart, selectionEnd)
}

/** Envuelve un campo de react-hook-form para que se formatee mientras se escribe. */
export function formatOnChange<TName extends string>(field: UseFormRegisterReturn<TName>, format: (value: string) => string): UseFormRegisterReturn<TName> {
  return {
    ...field,
    onChange: (event) => {
      if (event.target instanceof HTMLInputElement) applyFormat(event.target, format)
      return field.onChange(event)
    },
  }
}
