import type { CreatePatientFormValues } from './createPatientSchema'
import type { PatientProfile } from './patientService'

/** Fecha AAAA-MM-DD de la respuesta (el backend puede añadir hora y zona). */
export function birthDatePart(value: string | null): string | null {
  const datePart = value?.slice(0, 10) ?? null
  return datePart && /^\d{4}-\d{2}-\d{2}$/.test(datePart) ? datePart : null
}

/** Edad en años cumplidos, calculada a partir de la fecha registrada; null si no hay una fecha válida. */
export function ageFromBirthDate(value: string | null, today = new Date()): number | null {
  const datePart = birthDatePart(value)
  if (!datePart) return null
  const [year, month, day] = datePart.split('-').map(Number)
  let age = today.getFullYear() - year
  if (today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day)) age -= 1
  return age >= 0 && age < 150 ? age : null
}

const contactFields = [['telefono', 'teléfono'], ['direccion', 'dirección'], ['fecha_nacimiento', 'fecha de nacimiento']] as const

/** Datos opcionales sin registrar. Solo describe lo recibido; no inventa valores. */
export function missingPatientData(patient: Pick<PatientProfile, 'telefono' | 'direccion' | 'fecha_nacimiento'>): string[] {
  return contactFields.filter(([field]) => !patient[field]?.trim()).map(([, label]) => label)
}

export function missingDataLabel(missing: readonly string[]): string {
  if (missing.length === 0) return ''
  const list = missing.length === 1 ? missing[0] : `${missing.slice(0, -1).join(', ')} y ${missing[missing.length - 1]}`
  return `Sin ${list}`
}

export function patientInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  return ((words[0]?.charAt(0) ?? '') + (words[1]?.charAt(0) ?? '')).toLocaleUpperCase('es') || '?'
}

export const emptyPatientForm: CreatePatientFormValues = { nombres: '', cedula: '', telefono: '', direccion: '', fecha_nacimiento: '' }

/** true si el formulario de registro tiene algún dato escrito que convenga conservar como borrador. */
export function hasPatientDraft(values: CreatePatientFormValues | null | undefined): values is CreatePatientFormValues {
  return Boolean(values && Object.values(values).some((value) => value.trim() !== ''))
}
