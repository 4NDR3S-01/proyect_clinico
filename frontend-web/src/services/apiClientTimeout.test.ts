import { describe, expect, it, vi } from 'vitest'
import { API_TIMEOUT_MS, AUTH_FORBIDDEN_EVENT, AUTH_UNAUTHORIZED_EVENT, createApiClient } from './apiClient'
import { clinicalQueryClient } from './clinicalQuery'

describe('SEG-05 · HTTP client timeout', () => {
  it('applies a finite default timeout and clarifies timeout errors', () => {
    const client = createApiClient('https://api.clinica.test')
    expect(API_TIMEOUT_MS).toBe(20_000)
    expect(client.defaults.timeout).toBe(API_TIMEOUT_MS)
    expect(client.defaults.transitional?.clarifyTimeoutError).toBe(true)
  })

  it('rejects a timed-out request without publishing session events and without retrying', async () => {
    const unauthorized = vi.fn()
    const forbidden = vi.fn()
    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, unauthorized)
    window.addEventListener(AUTH_FORBIDDEN_EVENT, forbidden)
    const adapter = vi.fn(() => Promise.reject(Object.assign(new Error('timeout of 20000ms exceeded'), { isAxiosError: true, code: 'ETIMEDOUT' })))
    const client = createApiClient(undefined, () => 'token-confirmado')

    await expect(client.post('/agenda/cita-medica', { fecha: '2026-11-24' }, { adapter })).rejects.toMatchObject({ code: 'ETIMEDOUT' })

    expect(adapter).toHaveBeenCalledOnce()
    expect(unauthorized).not.toHaveBeenCalled()
    expect(forbidden).not.toHaveBeenCalled()
    window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, unauthorized)
    window.removeEventListener(AUTH_FORBIDDEN_EVENT, forbidden)
  })

  it('never retries queries or mutations automatically', () => {
    expect(clinicalQueryClient.getDefaultOptions().queries?.retry).toBe(false)
    expect(clinicalQueryClient.getDefaultOptions().mutations?.retry).toBe(false)
  })
})
