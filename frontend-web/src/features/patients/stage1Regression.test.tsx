import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../auth/authContext'
import { OdontogramPreview } from './OdontogramPreview'
import { PatientsPage } from './PatientsPage'
import { PatientWorkspace } from './PatientWorkspace'
import { getOdontogram, saveOdontogram } from './odontogramService'
import { createPatient, getPatient, getPatients, updatePatient } from './patientService'

vi.mock('./patientService', () => ({ getPatients: vi.fn(), getPatient: vi.fn(), createPatient: vi.fn(), updatePatient: vi.fn() }))
vi.mock('./odontogramService', async (original) => ({ ...await original<typeof import('./odontogramService')>(), getOdontogram: vi.fn(), saveOdontogram: vi.fn(), deleteOdontogram: vi.fn() }))

const patient = { id: 'patient-id', codigo_paciente: '001', nombres: 'Paciente Ficticio', cedula: '0999999999', telefono: null, direccion: null, fecha_nacimiento: '1990-01-01' }
const pageOf = (data: typeof patient[], total = data.length) => ({ data, current_page: 1, last_page: 1, per_page: 20, total, next_page_url: null, prev_page_url: null })
const http422 = (errors: Record<string, string[]>, message = 'Ya existe un paciente registrado con esta cédula.') => ({ isAxiosError: true, response: { status: 422, data: { message, errors } } })

function withAuth(children: React.ReactNode, role: 'doctora' | 'asistente' = 'doctora') {
  return <AuthContext.Provider value={{ status: 'authenticated', user: { id: 'u', name: 'Personal', username: 'personal', role, paciente_id: null, activo: true }, sessionError: null, login: async () => {}, logout: async () => {} }}>{children}</AuthContext.Provider>
}

beforeEach(() => vi.resetAllMocks())

describe('FUN-05 · errores 422 asociados al campo', () => {
  it('marks the rejected field on creation, focuses it and keeps the typed values', async () => {
    vi.mocked(getPatients).mockResolvedValue(pageOf([]))
    vi.mocked(createPatient).mockRejectedValue(http422({ cedula: ['Ya existe un paciente registrado con esta cédula.'] }))
    render(<MemoryRouter><PatientsPage/></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'Registrar paciente' }))
    const form = screen.getByRole('form', { name: 'Datos del nuevo paciente' })
    fireEvent.change(within(form).getByLabelText(/Nombres/), { target: { value: 'Paciente Duplicado' } })
    fireEvent.change(within(form).getByLabelText(/Cédula/), { target: { value: '0999910001' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Guardar paciente' }))

    const cedula = within(form).getByLabelText(/Cédula/)
    expect(await within(form).findByText('Ya existe un paciente registrado con esta cédula.')).toHaveAttribute('id', 'new-patient-cedula-error')
    expect(cedula).toHaveAttribute('aria-invalid', 'true')
    expect(cedula).toHaveAttribute('aria-describedby', 'new-patient-cedula-error')
    expect(cedula).toHaveFocus()
    expect(within(form).getByRole('alert')).toHaveTextContent('Revisa los campos marcados.')
    expect(cedula).toHaveValue('0999910001')
    expect(within(form).getByLabelText(/Nombres/)).toHaveValue('Paciente Duplicado')
  })

  it('keeps the server summary when an error does not belong to a visible field', async () => {
    vi.mocked(getPatients).mockResolvedValue(pageOf([]))
    vi.mocked(createPatient).mockRejectedValue(http422({ cedula: ['Cédula duplicada.'], paciente_id: ['Paciente bloqueado.'] }, 'Datos inválidos.'))
    render(<MemoryRouter><PatientsPage/></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'Registrar paciente' }))
    const form = screen.getByRole('form', { name: 'Datos del nuevo paciente' })
    fireEvent.change(within(form).getByLabelText(/Nombres/), { target: { value: 'Paciente' } })
    fireEvent.change(within(form).getByLabelText(/Cédula/), { target: { value: '0999910001' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Guardar paciente' }))

    expect(await within(form).findByText('Cédula duplicada.')).toBeInTheDocument()
    expect(within(form).getByRole('alert')).toHaveTextContent('Datos inválidos.')
  })

  it('does not keep stale server errors after closing and reopening the dialog', async () => {
    vi.mocked(getPatients).mockResolvedValue(pageOf([]))
    vi.mocked(createPatient).mockRejectedValue(http422({ cedula: ['Cédula duplicada.'] }))
    render(<MemoryRouter><PatientsPage/></MemoryRouter>)
    const trigger = screen.getByRole('button', { name: 'Registrar paciente' })
    fireEvent.click(trigger)
    let form = screen.getByRole('form', { name: 'Datos del nuevo paciente' })
    fireEvent.change(within(form).getByLabelText(/Nombres/), { target: { value: 'Paciente' } })
    fireEvent.change(within(form).getByLabelText(/Cédula/), { target: { value: '0999910001' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Guardar paciente' }))
    expect(await within(form).findByText('Cédula duplicada.')).toBeInTheDocument()

    fireEvent.click(within(form).getByRole('button', { name: 'Cancelar' }))
    fireEvent.click(trigger)
    form = screen.getByRole('form', { name: 'Datos del nuevo paciente' })
    expect(within(form).queryByText('Cédula duplicada.')).not.toBeInTheDocument()
    expect(within(form).getByLabelText(/Cédula/)).toHaveAttribute('aria-invalid', 'false')
  })

  it('marks the rejected field when editing a patient', async () => {
    vi.mocked(getPatient).mockResolvedValue(patient)
    vi.mocked(updatePatient).mockRejectedValue(http422({ cedula: ['La cédula ya está en uso.'] }))
    render(withAuth(<MemoryRouter initialEntries={['/pacientes/patient-id']}><Routes><Route element={<PatientWorkspace/>} path="/pacientes/:patientId"><Route element={<p>Contenido</p>} index/></Route></Routes></MemoryRouter>))
    fireEvent.click(await screen.findByRole('button', { name: 'Editar datos' }))
    fireEvent.change(screen.getByLabelText('Cédula'), { target: { value: '0999910002' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByText('La cédula ya está en uso.')).toBeInTheDocument()
    expect(screen.getByLabelText('Cédula')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Cédula')).toHaveFocus()
  })
})

describe('FUN-10 · pluralización', () => {
  it.each([[1, '1 paciente encontrado en el sistema.'], [2, '2 pacientes encontrados en el sistema.']])('uses the right number for %i', async (total, text) => {
    vi.mocked(getPatients).mockResolvedValue(pageOf(Array.from({ length: total }, (_, index) => ({ ...patient, id: `p-${index}`, codigo_paciente: `00${index}` })), total))
    render(<MemoryRouter><PatientsPage/></MemoryRouter>)
    expect(await screen.findByText(text)).toBeInTheDocument()
  })
})

describe('FUN-01 · odontograma fluido', () => {
  function renderChart() {
    return render(withAuth(<MemoryRouter><Routes><Route element={<Outlet context={patient}/>}><Route element={<OdontogramPreview/>} index/></Route></Routes></MemoryRouter>))
  }

  it('renders all 32 teeth in four labelled quadrants without a horizontal scroll container', async () => {
    vi.mocked(getOdontogram).mockResolvedValue(null)
    const { container } = renderChart()
    expect(await screen.findByText('Sin evaluación registrada')).toBeInTheDocument()

    const quadrants = [
      ['Cuadrante 1, superior derecho', [18, 17, 16, 15, 14, 13, 12, 11]],
      ['Cuadrante 2, superior izquierdo', [21, 22, 23, 24, 25, 26, 27, 28]],
      ['Cuadrante 4, inferior derecho', [48, 47, 46, 45, 44, 43, 42, 41]],
      ['Cuadrante 3, inferior izquierdo', [31, 32, 33, 34, 35, 36, 37, 38]],
    ] as const
    for (const [label, teeth] of quadrants) {
      const group = screen.getByRole('group', { name: label })
      expect(within(group).getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(teeth.map((tooth) => `Pieza ${tooth}`))
    }
    expect(screen.getAllByRole('button', { name: /^Pieza \d\d$/ })).toHaveLength(32)
    expect(container.querySelector('.odontogram-chart')).not.toBeNull()
    expect(container.querySelector('.overflow-x-auto')).toBeNull()
    expect(container.querySelector('.w-max')).toBeNull()
  })

  it('saves a tooth that used to be hidden behind the horizontal scroll (38) with the persisted contract', async () => {
    vi.mocked(getOdontogram).mockResolvedValue({ id: 'o', paciente_id: 'patient-id', datos: { legacy: { retain: true } } })
    vi.mocked(saveOdontogram).mockResolvedValue({ id: 'o', paciente_id: 'patient-id', datos: { legacy: { retain: true }, frontend_web_v1: { teeth: { '38': { condition: 'caries', note: 'Dato ficticio' } } } } })
    renderChart()
    expect(await screen.findByText('Sin evaluación registrada')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Pieza 38' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Caries' }))
    fireEvent.change(screen.getByLabelText('Observación'), { target: { value: 'Dato ficticio' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar odontograma' }))

    expect(await screen.findByText('Odontograma guardado correctamente.')).toBeInTheDocument()
    expect(saveOdontogram).toHaveBeenCalledWith('patient-id', { legacy: { retain: true }, frontend_web_v1: { teeth: { '38': { condition: 'caries', note: 'Dato ficticio' } } } })
    expect(screen.getByText('1 pieza marcada')).toBeInTheDocument()
  })

  it('keeps tooth selection working after the layout change', async () => {
    vi.mocked(getOdontogram).mockResolvedValue(null)
    renderChart()
    expect(await screen.findByText('Sin evaluación registrada')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Pieza 38' }))
    expect(screen.getByRole('button', { name: 'Pieza 38' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('complementary', { name: 'Detalle de la pieza 38' })).toBeInTheDocument()
  })
})
