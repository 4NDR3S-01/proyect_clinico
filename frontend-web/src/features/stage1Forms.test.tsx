import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AgendaPatientSearch } from './agenda/AgendaPatientSearch'
import { searchAgendaPatients } from './agenda/agendaService'
import { AssistantPasswordForm } from './assistant/AssistantPasswordForm'
import { ClinicalHistoryForm } from './clinical-history/ClinicalHistoryForm'
import { AssistantCreateForm } from './modules/AssistantCreateForm'

vi.mock('./agenda/agendaService', async (original) => ({ ...await original<typeof import('./agenda/agendaService')>(), searchAgendaPatients: vi.fn() }))

beforeEach(() => vi.resetAllMocks())

describe('FUN-05 · errores 422 por campo en otros formularios', () => {
  it('marks username and email on assistant creation and focuses the first rejected field', async () => {
    render(<AssistantCreateForm error="Revisa los campos marcados." fieldErrors={{ email: 'El correo ya está registrado.', username: 'El usuario ya existe.' }} onCreate={async () => false}/>)
    const email = screen.getByLabelText('Correo electrónico')
    expect(await screen.findByText('El correo ya está registrado.')).toHaveAttribute('id', 'assistant-email-error')
    expect(screen.getByText('El usuario ya existe.')).toBeInTheDocument()
    expect(email).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Usuario')).toHaveAttribute('aria-invalid', 'true')
    expect(email).toHaveFocus()
    expect(screen.getByLabelText('Nombre')).toHaveAttribute('aria-invalid', 'false')
  })

  it('marks the password field on assistant password change', async () => {
    render(<AssistantPasswordForm error="Revisa los campos marcados." fieldErrors={{ password: 'La contraseña es demasiado común.' }} onChangePassword={async () => false}/>)
    expect(await screen.findByText('La contraseña es demasiado común.')).toBeInTheDocument()
    expect(screen.getByLabelText('Nueva contraseña')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Nueva contraseña')).toHaveFocus()
  })

  it('marks clinical history fields and ignores fields that are not in the form', async () => {
    render(<MemoryRouter><ClinicalHistoryForm error="Revisa los campos marcados." fieldErrors={{ lugar_nacimiento: 'Máximo 255 caracteres.', paciente_id: 'Ya existe.' }} onSave={async () => {}}/></MemoryRouter>)
    const field = screen.getByLabelText('Lugar de nacimiento')
    expect(await screen.findByText('Máximo 255 caracteres.')).toBeInTheDocument()
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(field).toHaveFocus()
    expect(screen.queryByText('Ya existe.')).not.toBeInTheDocument()
  })
})

describe('A11Y-03 · opciones del combobox de pacientes', () => {
  it('computes every option name from its visible text, with a word separator', async () => {
    vi.mocked(searchAgendaPatients).mockResolvedValue({ data: [
      { id: 'p1', nombres: 'Lucía Ficticia Mora', codigo_paciente: '001', nombre_reserva: null },
      { id: null, nombres: null, codigo_paciente: null, nombre_reserva: 'Reserva Ficticia' },
    ] } as unknown as Awaited<ReturnType<typeof searchAgendaPatients>>)
    render(<AgendaPatientSearch disabled={false} onSelect={() => {}} selected={null}/>)
    fireEvent.change(screen.getByRole('combobox', { name: 'Buscar paciente' }), { target: { value: 'Fic' } })

    const listbox = await screen.findByRole('listbox')
    const first = await within(listbox).findByRole('option', { name: 'Lucía Ficticia Mora Código: 001' })
    expect(first).toHaveTextContent('Lucía Ficticia Mora')
    expect(first).toHaveTextContent('Código: 001')
  })

  it('en reservas cada opción muestra solo nombres y apellidos', async () => {
    vi.mocked(searchAgendaPatients).mockResolvedValue({ data: [
      { id: null, codigo_paciente: null, cedula: null, nombre_reserva: 'Reserva Ficticia', registrado: false },
    ] })
    render(<AgendaPatientSearch disabled={false} kind="reserva" onSelect={() => {}} selected={null}/>)
    fireEvent.change(screen.getByRole('combobox', { name: 'Nombres y apellidos' }), { target: { value: 'Fic' } })

    const listbox = await screen.findByRole('listbox')
    expect(await within(listbox).findByRole('option', { name: 'Reserva Ficticia' })).toHaveTextContent(/^Reserva Ficticia$/)
    expect(vi.mocked(searchAgendaPatients).mock.calls.at(-1)?.[0]).toEqual({ tipo: 'reserva', buscar: 'Fic' })
  })
})
