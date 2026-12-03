import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiClient } from '../services/apiClient'
import { activatePatientAccount, deactivatePatientAccount, getPatientAccounts, unlinkPatientAccount } from './assistant/patientAccountsService'
import { createExpense, deleteExpense, getCashSummary, getExpenses, updateExpense } from './cash/cashService'
import { getRecordedActions, getRecordedSessions, hideRecordedAction } from './audit/auditService'
import { getPatientEvidence } from './evidence/evidenceService'
import { laravelPage } from '../test/laravelPage'

const originalBase = apiClient.defaults.baseURL
afterEach(() => { vi.restoreAllMocks(); apiClient.defaults.baseURL = originalBase })

describe('confirmed backend paths', () => {
  it('filters patient accounts from GET /usuarios and calls the three confirmed mutations', async () => {
    apiClient.defaults.baseURL = 'http://api.test/api'
    const account = { id: 'account-1', name: 'Cuenta recibida', email: null, username: '0912345678', role: 'paciente', paciente_id: 'patient-1', activo: true, created_at: null }
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { data: [account, { ...account, id: 'assistant-1', role: 'asistente' }], current_page: 1, last_page: 1, per_page: 20, total: 2, next_page_url: null, prev_page_url: null } })
    const put = vi.spyOn(apiClient, 'put').mockResolvedValue({ data: { message: 'Confirmado', data: account } })
    expect(await getPatientAccounts()).toEqual([account])
    expect(get).toHaveBeenCalledWith('/usuarios', { params: { page: 1 }, signal: expect.any(AbortSignal) })
    await activatePatientAccount(account.id)
    await deactivatePatientAccount(account.id)
    await unlinkPatientAccount(account.id)
    expect(put.mock.calls.map(([path]) => path)).toEqual(['/usuarios/account-1/activar', '/usuarios/account-1/desactivar', '/usuarios/account-1/desvincular-paciente'])
  })

  it('traverses all Laravel user pages before presenting patient accounts', async () => {
    apiClient.defaults.baseURL = 'http://api.test/api'
    const account = { id: 'patient-account', name: 'Cuenta recibida', email: null, username: '0912345678', role: 'paciente', paciente_id: 'patient-1', activo: true, created_at: null }
    const get = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ data: { data: [{ ...account, id: 'assistant-account', role: 'asistente' }], current_page: 1, last_page: 2, per_page: 20, total: 2, next_page_url: '/usuarios?page=2', prev_page_url: null } }).mockResolvedValueOnce({ data: { data: [account], current_page: 2, last_page: 2, per_page: 20, total: 2, next_page_url: null, prev_page_url: '/usuarios?page=1' } })
    expect(await getPatientAccounts('Cuenta')).toEqual([account])
    expect(get).toHaveBeenNthCalledWith(1, '/usuarios', { params: { buscar: 'Cuenta', page: 1 }, signal: expect.any(AbortSignal) })
    expect(get).toHaveBeenNthCalledWith(2, '/usuarios', { params: { buscar: 'Cuenta', page: 2 }, signal: expect.any(AbortSignal) })
  })

  it('uses backend Caja totals and exact egreso endpoints', async () => {
    apiClient.defaults.baseURL = 'http://api.test/api'
    const movement = { id: 'activity-1', tipo: 'ingreso', fecha: '2026-10-04', concepto: 'Limpieza', ingreso: '10.00', egreso: '0.00', codigo_paciente: '008', nombres: 'Paciente' }
    const get = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ data: { periodo: 'dia', ingresos: '10.00', egresos: '3.00', saldo: '7.00', movimientos: [movement] } }).mockResolvedValueOnce({ data: { data: [] } })
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { message: 'Confirmado' } })
    const put = vi.spyOn(apiClient, 'put').mockResolvedValue({ data: { message: 'Confirmado' } })
    const remove = vi.spyOn(apiClient, 'delete').mockResolvedValue({ data: { message: 'Confirmado' } })
    const cash = await getCashSummary({ periodo: 'dia', fecha: '2026-10-04' })
    expect(cash.saldo).toBe('7.00')
    expect(cash.movimientos).toEqual([movement])
    await getExpenses({ fecha: '2026-10-04' })
    expect(get.mock.calls).toEqual([['/reportes/caja', { params: { periodo: 'dia', fecha: '2026-10-04' } }], ['/egresos', { params: { fecha: '2026-10-04' } }]])
    const payload = { fecha: '2026-10-04', concepto: 'Confirmado', monto: 3 }
    await createExpense(payload); await updateExpense('expense-1', { concepto: payload.concepto, monto: payload.monto }); await deleteExpense('expense-1')
    expect(post).toHaveBeenCalledWith('/egresos', payload)
    expect(put).toHaveBeenCalledWith('/egresos/expense-1', { concepto: payload.concepto, monto: payload.monto })
    expect(remove).toHaveBeenCalledWith('/egresos/expense-1')
  })

  it('uses audit and evidence read paths without a file URL', async () => {
    apiClient.defaults.baseURL = 'http://api.test/api'
    const get = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ data: laravelPage([]) }).mockResolvedValueOnce({ data: laravelPage([]) }).mockResolvedValueOnce({ data: { paciente: { id: 'patient-1', codigo_paciente: '001', nombres: 'Recibido' }, data: [] } })
    const remove = vi.spyOn(apiClient, 'delete').mockResolvedValue({ data: { message: 'Ocultada' } })
    await getRecordedActions({ fecha: '2026-10-04' }); await getRecordedSessions(); await getPatientEvidence('patient-1'); await hideRecordedAction('action-1')
    expect(get.mock.calls).toEqual([['/configuracion/acciones', { params: { fecha: '2026-10-04', page: 1, per_page: 50 } }], ['/configuracion/sesiones', { params: { page: 1, per_page: 50 } }], ['/evidencias-clinicas/paciente/patient-1']])
    expect(remove).toHaveBeenCalledWith('/configuracion/acciones/action-1')
  })
})
