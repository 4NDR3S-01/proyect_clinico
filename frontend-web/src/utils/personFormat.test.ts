import { describe, expect, it } from 'vitest'
import { patientSchema } from '../features/patients/createPatientSchema'
import { applyFormat, onlyDigits, titleCaseName, titleCaseSearch, trimName } from './personFormat'

const valid = { nombres: 'Juan Mero', cedula: '0912345678', telefono: '0987654321', direccion: '', fecha_nacimiento: '' }

describe('formato de datos de personas', () => {
  it('pone cada palabra del nombre con mayúscula inicial', () => {
    expect(titleCaseName('juan MERO')).toBe('Juan Mero')
    expect(titleCaseName('maría josé núñez')).toBe('María José Núñez')
    expect(trimName('  juan    mero  ')).toBe('Juan Mero')
  })

  it('en los buscadores no cambia códigos ni cédulas', () => {
    expect(titleCaseSearch('ana COD-002')).toBe('Ana COD-002')
    expect(titleCaseSearch('0912345678')).toBe('0912345678')
  })

  it('deja solo 10 dígitos en cédula y teléfono', () => {
    expect(onlyDigits('09-1234 5678ab')).toBe('0912345678')
    expect(onlyDigits('091234567890')).toBe('0912345678')
  })

  it('formatea el campo sin mover el cursor cuando el largo no cambia', () => {
    const input = document.createElement('input')
    document.body.append(input)
    input.value = 'juan mero'
    input.setSelectionRange(3, 3)
    applyFormat(input, titleCaseName)
    expect(input.value).toBe('Juan Mero')
    expect(input.selectionStart).toBe(3)
    input.remove()
  })
})

describe('reglas del formulario de paciente', () => {
  const errors = (values: Partial<typeof valid>, initial?: Partial<typeof valid>): Record<string, string> => {
    const result = patientSchema(initial).safeParse({ ...valid, ...values })
    return result.success ? {} : Object.fromEntries(result.error.issues.map((issue) => [String(issue.path[0]), issue.message]))
  }

  it('acepta datos válidos y guarda el nombre formateado', () => {
    const result = patientSchema().safeParse({ ...valid, nombres: ' juan   mero ' })
    expect(result.success && result.data.nombres).toBe('Juan Mero')
  })

  it('exige cédula y teléfono de 10 dígitos y nombres de 3 a 100 caracteres', () => {
    expect(errors({ cedula: '091234567' }).cedula).toBe('La cédula debe tener exactamente 10 dígitos numéricos.')
    expect(errors({ telefono: '09876' }).telefono).toBe('El teléfono debe tener exactamente 10 dígitos numéricos.')
    expect(errors({ nombres: 'Al' }).nombres).toBe('Los nombres deben tener al menos 3 caracteres.')
    expect(errors({ nombres: 'a'.repeat(101) }).nombres).toBe('Los nombres deben tener como máximo 100 caracteres.')
    expect(errors({ telefono: '' })).toEqual({})
  })

  it('al editar no vuelve a validar un dato antiguo que no se cambió', () => {
    const initial = { ...valid, cedula: '12345' }
    expect(errors({ cedula: '12345', direccion: 'Calle nueva' }, initial)).toEqual({})
    expect(errors({ cedula: '123456' }, initial).cedula).toBeDefined()
  })
})
