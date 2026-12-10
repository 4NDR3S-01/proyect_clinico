import { describe, expect, it } from 'vitest'
import { pluralize } from './plural'
import { connectionErrorMessage, requestError, TIMEOUT_ERROR_MESSAGE } from './requestError'
import { coversAllFields, serverFieldErrors } from './serverValidation'
import { resolveReturnPath } from '../features/auth/returnPath'

const http422 = (errors: unknown, message = 'The given data was invalid.') => ({ isAxiosError: true, response: { status: 422, data: { message, errors } } })

describe('FUN-05 · serverFieldErrors', () => {
  it('maps the first Laravel message of each field', () => {
    expect(serverFieldErrors(http422({ cedula: ['Ya existe un paciente registrado con esta cédula.', 'Otro'], nombres: ['Obligatorio.'] })))
      .toEqual({ cedula: 'Ya existe un paciente registrado con esta cédula.', nombres: 'Obligatorio.' })
  })

  it('ignores non-422 errors, missing maps and messages that look like internal details', () => {
    expect(serverFieldErrors({ isAxiosError: true, response: { status: 409, data: { errors: { cedula: ['x'] } } } })).toBeNull()
    expect(serverFieldErrors(http422(undefined))).toBeNull()
    expect(serverFieldErrors(http422(['cedula']))).toBeNull()
    expect(serverFieldErrors(http422({ cedula: ['SQLSTATE[23505] duplicate key'], nombres: [''] }))).toBeNull()
    expect(serverFieldErrors(new Error('network'))).toBeNull()
  })

  it('only summarizes as field errors when every error belongs to a visible field', () => {
    expect(coversAllFields({ cedula: 'x' }, ['nombres', 'cedula'])).toBe(true)
    expect(coversAllFields({ cedula: 'x', paciente_id: 'y' }, ['nombres', 'cedula'])).toBe(false)
    expect(coversAllFields(null, ['cedula'])).toBe(false)
  })
})

describe('FUN-10 · pluralize', () => {
  it.each([[0, '0 pacientes encontrados'], [1, '1 paciente encontrado'], [2, '2 pacientes encontrados']])('%i', (count, expected) => {
    expect(pluralize(count, 'paciente encontrado', 'pacientes encontrados')).toBe(expected)
  })
})

describe('SEG-05 · connection messages', () => {
  it('distinguishes an expired timeout from a generic network failure', () => {
    expect(connectionErrorMessage({ isAxiosError: true, code: 'ETIMEDOUT' })).toBe(TIMEOUT_ERROR_MESSAGE)
    expect(connectionErrorMessage({ isAxiosError: true, code: 'ERR_NETWORK' })).toBe('No fue posible comunicarse con el servidor.')
    expect(requestError({ isAxiosError: true, code: 'ETIMEDOUT' }, 'fallback')).toBe(TIMEOUT_ERROR_MESSAGE)
  })
})

describe('FUN-04 · resolveReturnPath', () => {
  it('returns to an allowed internal route keeping query and hash', () => {
    expect(resolveReturnPath({ from: '/caja?periodo=mes#movimientos' }, 'doctora')).toBe('/caja?periodo=mes#movimientos')
    expect(resolveReturnPath({ from: '/pacientes/abc/historial' }, 'asistente')).toBe('/pacientes/abc/historial')
  })

  it('falls back to the Dashboard when the new role cannot open the previous route', () => {
    expect(resolveReturnPath({ from: '/caja' }, 'asistente')).toBe('/')
    expect(resolveReturnPath({ from: '/usuarios' }, 'asistente')).toBe('/')
    expect(resolveReturnPath({ from: '/agenda' }, undefined)).toBe('/')
  })

  it.each([
    ['https://evil.example/caja'], ['//evil.example/caja'], ['/\\evil.example'], ['javascript:alert(1)'],
    ['/acceso'], ['/inicio'], ['/recuperar-contrasena'], ['/ruta-desconocida'], ['/caja\nSet-Cookie'], [`/${'a'.repeat(2100)}`],
  ])('rejects unsafe or public destination %s', (from) => {
    expect(resolveReturnPath({ from }, 'doctora')).toBe('/')
  })

  it('ignores missing or malformed navigation state', () => {
    expect(resolveReturnPath(undefined, 'doctora')).toBe('/')
    expect(resolveReturnPath({ from: 42 }, 'doctora')).toBe('/')
    expect(resolveReturnPath('/caja', 'doctora')).toBe('/')
  })
})
