import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearClinicalViewState } from '../../services/clinicalViewState'
import { PatientsPage } from './PatientsPage'
import { getPatients } from './patientService'

vi.mock('./patientService', () => ({ getPatients: vi.fn(), getPatient: vi.fn(), createPatient: vi.fn(), updatePatient: vi.fn() }))

const patient = (n: number, complete: boolean) => ({ id: `p-${n}`, codigo_paciente: String(n).padStart(3, '0'), nombres: `Paciente Ficticio ${n}`, cedula: `09${String(n).padStart(8, '0')}`, telefono: complete ? '0990000000' : null, direccion: 'Calle Ficticia', fecha_nacimiento: '1990-01-01' })

beforeEach(() => { vi.resetAllMocks(); clearClinicalViewState() })

describe('Etapa 7 · contadores de Pacientes', () => {
  it('distingue el total global del backend de los contadores de la página actual sin inventar totales', async () => {
    const data = Array.from({ length: 20 }, (_, i) => patient(i + 1, i % 4 !== 0))
    vi.mocked(getPatients).mockResolvedValue({ data, current_page: 1, last_page: 3, per_page: 20, total: 50, next_page_url: '/pacientes?page=2', prev_page_url: null })
    render(<MemoryRouter><PatientsPage/></MemoryRouter>)

    // Global: solo el `total` que envía el backend.
    expect(await screen.findByText('50 pacientes encontrados en el sistema.')).toBeInTheDocument()

    // Página: rótulo visible y grupo con nombre accesible explícito; los contadores cuentan solo los 20 recibidos.
    expect(screen.getByText('En esta página')).toHaveAttribute('aria-hidden', 'true')
    const group = screen.getByRole('group', { name: 'Mostrar pacientes de esta página' })
    expect(within(group).getByRole('button', { name: 'Todos 20' })).toBeInTheDocument()
    expect(within(group).getByRole('button', { name: 'Datos incompletos 5' })).toBeInTheDocument()
    expect(screen.queryByText(/de 50 incompletos|incompletos en el sistema/)).not.toBeInTheDocument()
  })
})
