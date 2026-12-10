import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { AxiosError, AxiosHeaders } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiClient } from '../../services/apiClient'
import { OwnPasswordForm } from './OwnPasswordForm'
import { changeOwnPassword, OWN_PASSWORD_SUCCESS } from './ownPasswordService'

afterEach(() => { vi.restoreAllMocks() })

function axios422(errors: Record<string, string[]>) {
  const config = { headers: new AxiosHeaders() }
  return new AxiosError('Unprocessable', 'ERR_BAD_REQUEST', config, null, { status: 422, statusText: 'Unprocessable', headers: {}, config, data: { message: 'Error', errors } })
}

function fill(actual: string, nueva: string, confirmacion = nueva) {
  fireEvent.change(screen.getByLabelText('Contraseña actual'), { target: { value: actual } })
  fireEvent.change(screen.getByLabelText('Nueva contraseña'), { target: { value: nueva } })
  fireEvent.change(screen.getByLabelText('Confirmar nueva contraseña'), { target: { value: confirmacion } })
  fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }))
}

describe('ownPasswordService', () => {
  it('sends the current and new password to PUT /perfil/password', async () => {
    const put = vi.spyOn(apiClient, 'put').mockResolvedValue({ data: { message: 'Listo.' } })
    const values = { password_actual: 'actual-123', password: 'nueva-1234', password_confirmation: 'nueva-1234' }
    expect(await changeOwnPassword(values)).toBe('Listo.')
    expect(put).toHaveBeenCalledExactlyOnceWith('/perfil/password', values)
  })

  it('falls back to a fixed success message when the response has none', async () => {
    vi.spyOn(apiClient, 'put').mockResolvedValue({ data: '' })
    expect(await changeOwnPassword({ password_actual: 'a', password: 'b', password_confirmation: 'b' })).toBe(OWN_PASSWORD_SUCCESS)
  })
})

describe('OwnPasswordForm', () => {
  it('validates locally before calling the server', async () => {
    const put = vi.spyOn(apiClient, 'put')
    render(<OwnPasswordForm/>)

    fill('', 'corta', 'otra')
    expect(await screen.findByText('Escribe tu contraseña actual.')).toBeInTheDocument()
    expect(screen.getByText('La contraseña debe tener al menos 8 caracteres.')).toBeInTheDocument()
    expect(screen.getByText('Las contraseñas deben coincidir.')).toBeInTheDocument()

    fill('misma-clave-1', 'misma-clave-1')
    expect(await screen.findByText('La nueva contraseña debe ser diferente de la actual.')).toBeInTheDocument()

    fill('actual-123', 'ñ'.repeat(37))
    expect(await screen.findByText('La contraseña no puede superar 72 bytes.')).toBeInTheDocument()
    expect(put).not.toHaveBeenCalled()
  })

  it('shows the success message and clears the fields', async () => {
    vi.spyOn(apiClient, 'put').mockResolvedValue({ data: { message: 'Contraseña cambiada correctamente. Se cerraron tus otras sesiones.' } })
    const onBusyChange = vi.fn()
    render(<OwnPasswordForm onBusyChange={onBusyChange}/>)

    fill('actual-123', 'nueva-1234')

    expect(await screen.findByRole('status')).toHaveTextContent('Se cerraron tus otras sesiones.')
    expect(screen.getByLabelText('Contraseña actual')).toHaveValue('')
    expect(screen.getByLabelText('Nueva contraseña')).toHaveValue('')
    expect(onBusyChange).toHaveBeenCalledWith(true)
    await waitFor(() => expect(onBusyChange).toHaveBeenLastCalledWith(false))
  })

  it('marks the current-password field when the server rejects it', async () => {
    vi.spyOn(apiClient, 'put').mockRejectedValue(axios422({ password_actual: ['La contraseña actual no es correcta.'] }))
    render(<OwnPasswordForm/>)

    fill('equivocada', 'nueva-1234')

    expect(await screen.findByText('La contraseña actual no es correcta.')).toBeInTheDocument()
    expect(screen.getByLabelText('Contraseña actual')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('shows a generic alert for errors that are not about a field', async () => {
    const config = { headers: new AxiosHeaders() }
    vi.spyOn(apiClient, 'put').mockRejectedValue(new AxiosError('Too many', 'ERR_BAD_REQUEST', config, null, { status: 429, statusText: 'Too Many Requests', headers: {}, config, data: { message: 'Demasiados intentos. Espera un minuto.' } }))
    render(<OwnPasswordForm/>)

    fill('actual-123', 'nueva-1234')

    expect(await screen.findByRole('alert')).toHaveTextContent('Demasiados intentos. Espera un minuto.')
  })
})
