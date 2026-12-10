import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FormField } from '../../components/ui/FormField'
import { clearClinicalViewState } from '../../services/clinicalViewState'
import { AuthContext } from '../auth/authContext'
import { PatientsPage } from './PatientsPage'
import { PatientWorkspace } from './PatientWorkspace'
import { ageFromBirthDate, hasPatientDraft, missingDataLabel, missingPatientData, patientInitials } from './patientDisplay'
import { createPatient, getPatient, getPatients, updatePatient } from './patientService'

vi.mock('./patientService', () => ({ getPatients: vi.fn(), getPatient: vi.fn(), createPatient: vi.fn(), updatePatient: vi.fn() }))

const complete = { id: 'p-1', codigo_paciente: '001', nombres: 'Ana Ficticia Ruiz', cedula: '0911111111', telefono: '0991111111', direccion: 'Calle Ficticia', fecha_nacimiento: '1990-05-20' }
const incomplete = { id: 'p-2', codigo_paciente: '002', nombres: 'Luis Prueba Vera', cedula: '0922222222', telefono: null, direccion: null, fecha_nacimiento: '1985-01-10T05:00:00.000000Z' }
const pageOf = (data: (typeof complete | typeof incomplete)[], total = data.length, current_page = 1) => ({ data, current_page, last_page: Math.max(1, Math.ceil(total / 20)), per_page: 20, total, next_page_url: total > current_page * 20 ? '/pacientes?page=2' : null, prev_page_url: current_page > 1 ? '/pacientes?page=1' : null })

beforeEach(() => { vi.resetAllMocks(); clearClinicalViewState() })

const renderList = () => render(<MemoryRouter><PatientsPage/></MemoryRouter>)

describe('Etapa 4.2 · utilidades de presentación', () => {
  it('calcula la edad cumplida desde la fecha registrada, también con hora y zona', () => {
    expect(ageFromBirthDate('1990-05-20', new Date(2026, 4, 19))).toBe(35)
    expect(ageFromBirthDate('1990-05-20', new Date(2026, 4, 20))).toBe(36)
    expect(ageFromBirthDate('1985-01-10T05:00:00.000000Z', new Date(2026, 10, 30))).toBe(41)
    expect(ageFromBirthDate(null)).toBeNull()
    expect(ageFromBirthDate('no-es-fecha')).toBeNull()
  })

  it('describe solo los datos opcionales que faltan, sin inventar valores', () => {
    expect(missingPatientData(complete)).toEqual([])
    expect(missingPatientData(incomplete)).toEqual(['teléfono', 'dirección'])
    expect(missingDataLabel(['teléfono', 'dirección', 'fecha de nacimiento'])).toBe('Sin teléfono, dirección y fecha de nacimiento')
    expect(patientInitials('  ana  ficticia ruiz')).toBe('AF')
    expect(hasPatientDraft({ nombres: '  ', cedula: '', telefono: '', direccion: '', fecha_nacimiento: '' })).toBe(false)
    expect(hasPatientDraft({ nombres: 'Ana', cedula: '', telefono: '', direccion: '', fecha_nacimiento: '' })).toBe(true)
  })
})

describe('Etapa 4.2 · directorio de pacientes', () => {
  it('muestra el rango recibido y filtra solo la página actual por datos incompletos', async () => {
    vi.mocked(getPatients).mockResolvedValue(pageOf([complete, incomplete], 26))
    renderList()
    expect(await screen.findByText('Mostrando 1–2 de 26')).toBeInTheDocument()
    const list = screen.getByRole('list', { name: 'Pacientes registrados' })
    expect(within(list).getAllByRole('link')).toHaveLength(2)
    expect(within(list).getByRole('link', { name: /Luis Prueba Vera/ })).toHaveAccessibleName(expect.stringContaining('Datos incompletos (sin teléfono y dirección)'))
    const filter = screen.getByRole('button', { name: /Datos incompletos/ })
    expect(filter).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(filter)
    expect(filter).toHaveAttribute('aria-pressed', 'true')
    expect(within(list).getAllByRole('link')).toHaveLength(1)
    expect(screen.getByText('Filtro aplicado solo a los pacientes de esta página.')).toBeInTheDocument()
    expect(getPatients).toHaveBeenCalledTimes(1)
  })

  it('el atajo «/» enfoca el buscador salvo cuando se escribe en otro campo', async () => {
    vi.mocked(getPatients).mockResolvedValue(pageOf([complete]))
    renderList()
    await screen.findByText('Mostrando 1–1 de 1')
    const search = screen.getByRole('searchbox', { name: 'Buscar pacientes' })
    fireEvent.keyDown(document.body, { key: '/' })
    expect(search).toHaveFocus()
    search.blur()
    const other = document.createElement('input')
    document.body.append(other)
    other.focus()
    fireEvent.keyDown(other, { key: '/' })
    expect(other).toHaveFocus()
    other.remove()
  })

  it('«Limpiar búsqueda» vuelve al listado completo y enfoca el buscador', async () => {
    vi.mocked(getPatients).mockResolvedValueOnce(pageOf([complete])).mockResolvedValueOnce(pageOf([])).mockResolvedValue(pageOf([complete]))
    renderList()
    await screen.findByText('Mostrando 1–1 de 1')
    const search = screen.getByRole('searchbox', { name: 'Buscar pacientes' })
    fireEvent.change(search, { target: { value: 'sin coincidencia' } })
    fireEvent.click(await screen.findByRole('button', { name: 'Limpiar búsqueda' }))
    expect(search).toHaveValue('')
    expect(search).toHaveFocus()
    expect(await screen.findByRole('link', { name: /Ana Ficticia Ruiz/ })).toBeInTheDocument()
  })

  it('conserva lo escrito al cerrar el registro y permite empezar de nuevo', async () => {
    vi.mocked(getPatients).mockResolvedValue(pageOf([]))
    renderList()
    const trigger = screen.getByRole('button', { name: 'Registrar paciente' })
    expect(trigger).toHaveAttribute('aria-haspopup', 'dialog')
    fireEvent.click(trigger)
    fireEvent.change(screen.getByLabelText(/Nombres/), { target: { value: 'Borrador Ficticio' } })
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    fireEvent.click(trigger)
    expect(screen.getByLabelText(/Nombres/)).toHaveValue('Borrador Ficticio')
    expect(screen.getByText(/Se recuperaron los datos/).closest('[role="status"]')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Empezar de nuevo' }))
    expect(screen.getByLabelText(/Nombres/)).toHaveValue('')
    expect(screen.queryByText(/Se recuperaron los datos/)).not.toBeInTheDocument()
    expect(createPatient).not.toHaveBeenCalled()
  })

  it('mantiene el borrador solo en memoria: nada en el almacenamiento y se pierde al desmontar (cierre de sesión)', async () => {
    vi.mocked(getPatients).mockResolvedValue(pageOf([]))
    const view = renderList()
    fireEvent.click(screen.getByRole('button', { name: 'Registrar paciente' }))
    fireEvent.change(screen.getByLabelText(/Nombres/), { target: { value: 'Dato Personal Ficticio' } })
    fireEvent.change(screen.getByLabelText(/Cédula/), { target: { value: '0933333333' } })
    fireEvent.keyDown(document, { key: 'Escape' })
    const stored = [localStorage, sessionStorage].flatMap((storage) => Array.from({ length: storage.length }, (_, index) => storage.getItem(storage.key(index) ?? '') ?? ''))
    expect(stored.join(' ')).not.toMatch(/Dato Personal Ficticio|0933333333/)
    view.unmount()
    renderList()
    fireEvent.click(screen.getByRole('button', { name: 'Registrar paciente' }))
    expect(screen.getByLabelText(/Nombres/)).toHaveValue('')
  })

  it('bloquea la edición de campos mientras se guarda y envía exactamente lo que se veía', async () => {
    vi.mocked(getPatients).mockResolvedValue(pageOf([]))
    let resolve!: (value: Awaited<ReturnType<typeof createPatient>>) => void
    vi.mocked(createPatient).mockReturnValue(new Promise((done) => { resolve = done }))
    renderList()
    fireEvent.click(screen.getByRole('button', { name: 'Registrar paciente' }))
    fireEvent.change(screen.getByLabelText(/Nombres/), { target: { value: complete.nombres } })
    fireEvent.change(screen.getByLabelText(/Cédula/), { target: { value: complete.cedula } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar paciente' }))
    expect(await screen.findByRole('button', { name: 'Registrando…' })).toBeDisabled()
    for (const label of [/Nombres/, /Cédula/, /Teléfono/, /Dirección/, /Fecha de nacimiento/]) expect(screen.getByLabelText(label)).toHaveAttribute('readonly')
    expect(screen.getByRole('form', { name: 'Datos del nuevo paciente' })).toHaveAttribute('aria-busy', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Registrando…' }))
    expect(createPatient).toHaveBeenCalledTimes(1)
    expect(createPatient).toHaveBeenCalledWith({ nombres: complete.nombres, cedula: complete.cedula, telefono: null, direccion: null, fecha_nacimiento: null })
    resolve({ message: 'Paciente registrado correctamente.', patient: complete })
    expect(await screen.findByText('Paciente registrado correctamente.')).toBeInTheDocument()
  })

  it('resalta en el listado al paciente recién registrado', async () => {
    vi.mocked(getPatients).mockResolvedValueOnce(pageOf([incomplete])).mockResolvedValue(pageOf([complete, incomplete]))
    vi.mocked(createPatient).mockResolvedValue({ message: 'Paciente registrado correctamente.', patient: complete })
    renderList()
    await screen.findByText('Mostrando 1–1 de 1')
    fireEvent.click(screen.getByRole('button', { name: 'Registrar paciente' }))
    fireEvent.change(screen.getByLabelText(/Nombres/), { target: { value: complete.nombres } })
    fireEvent.change(screen.getByLabelText(/Cédula/), { target: { value: complete.cedula } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar paciente' }))
    const row = await screen.findByRole('link', { name: /Ana Ficticia Ruiz/ })
    expect(row).toHaveClass('patients-row-new')
    expect(screen.getByRole('link', { name: /Luis Prueba Vera/ })).not.toHaveClass('patients-row-new')
  })

  it('tras registrar descarta el borrador y anuncia el resultado', async () => {
    vi.mocked(getPatients).mockResolvedValue(pageOf([]))
    vi.mocked(createPatient).mockResolvedValue({ message: 'Paciente registrado correctamente.', patient: complete })
    renderList()
    const trigger = screen.getByRole('button', { name: 'Registrar paciente' })
    fireEvent.click(trigger)
    fireEvent.change(screen.getByLabelText(/Nombres/), { target: { value: complete.nombres } })
    fireEvent.change(screen.getByLabelText(/Cédula/), { target: { value: complete.cedula } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar paciente' }))
    expect(await screen.findByText('Paciente registrado correctamente.')).toBeInTheDocument()
    expect(trigger).toHaveFocus()
    fireEvent.click(trigger)
    expect(screen.getByLabelText(/Nombres/)).toHaveValue('')
  })
})

describe('Etapa 4.2 · expediente', () => {
  const renderRecord = () => render(<AuthContext.Provider value={{ status: 'authenticated', user: { id: 'u', name: 'Personal', username: 'personal', role: 'doctora', paciente_id: null, activo: true }, sessionError: null, login: async () => {}, logout: async () => {} }}><MemoryRouter initialEntries={['/pacientes/p-2/historial']}><Routes><Route element={<PatientWorkspace/>} path="/pacientes/:patientId"><Route element={<p>Contenido del historial</p>} path="historial"/></Route></Routes></MemoryRouter></AuthContext.Provider>)

  it('presenta un encabezado compacto con datos clave y datos faltantes', async () => {
    vi.mocked(getPatient).mockResolvedValue(incomplete)
    renderRecord()
    expect(await screen.findByRole('heading', { level: 1, name: 'Luis Prueba Vera' })).toBeInTheDocument()
    const keyData = screen.getByRole('list', { name: 'Datos clave' })
    expect(keyData).toHaveTextContent('Código 002')
    expect(keyData).toHaveTextContent('C.I. 0922222222')
    expect(keyData).not.toHaveTextContent('Tel.')
    expect(screen.getByText('Datos incompletos')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Historial clínico' })).toHaveAttribute('aria-current', 'page')
  })

  it('pide confirmación aunque se pulse Escape justo después de escribir', async () => {
    vi.mocked(getPatient).mockResolvedValue(complete)
    renderRecord()
    fireEvent.click(await screen.findByRole('button', { name: 'Editar datos' }))
    const dialog = screen.getByRole('dialog', { name: 'Editar datos del paciente' })
    expect(within(dialog).getByRole('button', { name: 'Guardar cambios' })).toBeDisabled()
    fireEvent.change(within(dialog).getByLabelText('Dirección'), { target: { value: 'Otra dirección' } })
    fireEvent.keyDown(document, { key: 'Escape' })
    const confirmation = await screen.findByRole('alertdialog', { name: '¿Descartar los cambios?' })
    expect(screen.getAllByRole('alertdialog')).toHaveLength(1)
    // Escape en la confirmación equivale a cancelar: el formulario y lo escrito siguen ahí.
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(confirmation).not.toBeInTheDocument())
    expect(screen.getByRole('dialog', { name: 'Editar datos del paciente' })).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Dirección')).toHaveValue('Otra dirección')
    expect(updatePatient).not.toHaveBeenCalled()
  })

  it('cierra sin confirmar cuando no hay cambios y devuelve el foco a «Editar datos»', async () => {
    vi.mocked(getPatient).mockResolvedValue(complete)
    renderRecord()
    const edit = await screen.findByRole('button', { name: 'Editar datos' })
    fireEvent.click(edit)
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(edit).toHaveFocus()
  })
})

describe('Etapa 4.2 · componentes y estilos', () => {
  it('FormField no incluye la ayuda ni el error en el nombre accesible del campo', () => {
    render(<FormField error="La cédula es obligatoria." hint="Sin guiones." id="cedula" label="Cédula" required/>)
    const input = screen.getByRole('textbox', { name: 'Cédula' })
    expect(input).toHaveAccessibleDescription('Sin guiones. La cédula es obligatoria.')
    expect(input).toBeRequired()
  })

  it('patients.css solo declara selectores del módulo', () => {
    const css = readFileSync(resolve('src/features/patients/patients.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/@keyframes[^{]+\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g, '')
    const selectors = [...css.matchAll(/(^|})\s*([^@{}][^{}]*?)\s*\{/g)].map((match) => match[2].trim()).filter((selector) => !selector.startsWith('@'))
    expect(selectors.length).toBeGreaterThan(20)
    for (const rule of selectors) for (const part of rule.split(',')) expect(part.trim()).toMatch(/^\.patients-/)
  })
})
