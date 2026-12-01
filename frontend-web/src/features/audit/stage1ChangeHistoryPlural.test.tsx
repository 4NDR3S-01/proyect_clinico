import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../auth/authContext'
import { ChangeHistorySection } from './ChangeHistorySection'
import { getChangeHistory } from './changeHistoryService'

vi.mock('./changeHistoryService', () => ({ getChangeHistory: vi.fn() }))

const change = (id: number) => ({ id, fecha: '2026-11-23T10:00:00-05:00', esquema: 'clinica', tabla: 'pacientes', registro_id: `patient-${id}`, operacion: 'UPDATE' as const, usuario_id: null, usuario: null, rol: null, campos_modificados: ['telefono'], datos_anteriores: { telefono: '0990000000' }, datos_nuevos: { telefono: '0990000001' }, ip: null })

function show() {
  return render(<AuthContext.Provider value={{ status: 'authenticated', user: { id: 'staff', name: 'Personal', username: 'personal', role: 'doctora', paciente_id: null, activo: true }, sessionError: null, login: async () => {}, logout: async () => {} }}><ChangeHistorySection/></AuthContext.Provider>)
}

beforeEach(() => vi.resetAllMocks())

describe('FUN-10 · pluralización del historial de cambios', () => {
  it.each([[1, '1 registro recibido · Máximo 200.'], [3, '3 registros recibidos · Máximo 200.']])('counts %i record(s) with the right number', async (count, text) => {
    vi.mocked(getChangeHistory).mockResolvedValue(Array.from({ length: count }, (_, index) => change(index + 1)))
    show()
    expect(await screen.findByText(new RegExp(`^${text.replace('.', '\\.')}`))).toBeInTheDocument()
  })
})
