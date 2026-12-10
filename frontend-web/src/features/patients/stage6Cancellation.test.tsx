import { act, render, screen, waitFor } from '@testing-library/react'
import { useEffect } from 'react'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../auth/authContext'
import { ClinicalHistorySection } from '../clinical-history/ClinicalHistorySection'
import { getClinicalHistoryByPatient } from '../clinical-history/clinicalHistoryService'
import { PatientWorkspace } from './PatientWorkspace'
import { getPatient, type Patient } from './patientService'

vi.mock('./patientService', () => ({ getPatients: vi.fn(), getPatient: vi.fn(), createPatient: vi.fn(), updatePatient: vi.fn() }))
vi.mock('../clinical-history/clinicalHistoryService', () => ({ getClinicalHistoryByPatient: vi.fn(), createClinicalHistory: vi.fn(), updateClinicalHistory: vi.fn() }))

const patient = (id: string, name: string) => ({ id, codigo_paciente: '001', nombres: name, apellidos: 'Ficticio', cedula: '0000000000', fecha_nacimiento: '1990-01-01', sexo: 'F', telefono: null, correo: null, direccion: null, ocupacion: null, estado_civil: null, contacto_emergencia: null, telefono_emergencia: null, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' }) as unknown as Patient

const navigation: { go: (path: string) => void } = { go: () => undefined }
function Navigator() { const navigate = useNavigate(); useEffect(() => { navigation.go = (path) => { void navigate(path) } }, [navigate]); return null }

function renderWorkspace(path: string) {
  render(<AuthContext.Provider value={{ status: 'authenticated', user: { id: 'u', name: 'Doctora', username: 'doctora', role: 'doctora', paciente_id: null, activo: true }, sessionError: null, login: async () => {}, logout: async () => {} }}>
    <MemoryRouter initialEntries={[path]}><Navigator/><Routes><Route element={<PatientWorkspace/>} path="/pacientes/:patientId"><Route element={<ClinicalHistorySection/>} path="historial"/></Route><Route element={<h1>Pacientes</h1>} path="/pacientes"/></Routes></MemoryRouter>
  </AuthContext.Provider>)
}

beforeEach(() => { vi.resetAllMocks() })

describe('Etapa 6.3 · cancelación de peticiones al navegar entre expedientes', () => {
  it('al cambiar de expediente cancela la petición del paciente anterior y solo muestra el nuevo', async () => {
    const signals: AbortSignal[] = []
    vi.mocked(getPatient).mockImplementation((id, signal) => {
      signals.push(signal!)
      return id === 'p-1' ? new Promise(() => undefined) : Promise.resolve(patient(id, 'Segunda'))
    })
    vi.mocked(getClinicalHistoryByPatient).mockReturnValue(new Promise(() => undefined))
    renderWorkspace('/pacientes/p-1/historial')
    await waitFor(() => expect(signals).toHaveLength(1))
    expect(signals[0].aborted).toBe(false)
    act(() => navigation.go('/pacientes/p-2/historial'))
    expect(await screen.findByRole('heading', { name: /Segunda/ })).toBeInTheDocument()
    expect(signals[0].aborted).toBe(true)
    expect(signals.at(-1)?.aborted).toBe(false)
  })

  it('al salir del expediente cancela la consulta del historial clínico en curso', async () => {
    vi.mocked(getPatient).mockResolvedValue(patient('p-1', 'Primera'))
    const signals: AbortSignal[] = []
    vi.mocked(getClinicalHistoryByPatient).mockImplementation((_id, signal) => { signals.push(signal!); return new Promise(() => undefined) })
    renderWorkspace('/pacientes/p-1/historial')
    expect(await screen.findByRole('heading', { name: /Primera/ })).toBeInTheDocument()
    await waitFor(() => expect(signals.length).toBeGreaterThan(0))
    expect(signals.at(-1)?.aborted).toBe(false)
    act(() => navigation.go('/pacientes'))
    expect(await screen.findByRole('heading', { name: 'Pacientes' })).toBeInTheDocument()
    expect(signals.every((signal) => signal.aborted)).toBe(true)
  })
})
