import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LayoutDashboard, UserRound, Wallet } from 'lucide-react'
import { useClinicalViewState } from '../../services/clinicalViewState'
import type { UserRole } from '../auth/authService'
import { getPatients, type Patient } from '../patients/patientService'
import type { PaletteModule } from './CommandPalette'
import { CommandPaletteTrigger } from './CommandPaletteTrigger'

// Etapa 5.2: buscador global con Ctrl + K, permisos por rol y sin persistencia de datos sensibles.
vi.mock('../patients/patientService', () => ({ getPatients: vi.fn() }))

const patient = (index: number): Patient => ({ id: `patient-${index}`, codigo_paciente: String(index).padStart(3, '0'), nombres: `Paciente Ficticia ${index}`, cedula: `09${index}`, telefono: null, direccion: null, fecha_nacimiento: null })
const page = (patients: Patient[], total = patients.length) => ({ data: patients, current_page: 1, last_page: 1, per_page: 15, total, next_page_url: null, prev_page_url: null })
const allModules: (PaletteModule & { area?: string })[] = [
  { to: '/', label: 'Dashboard', group: 'General', icon: LayoutDashboard },
  { to: '/pacientes', label: 'Pacientes', group: 'Atención clínica', icon: UserRound },
  { to: '/caja', label: 'Caja', group: 'Gestión', icon: Wallet },
]

function Probe() {
  const location = useLocation()
  const [search] = useClinicalViewState('patients.search', () => '')
  return <output data-testid="location">{location.pathname}|{(location.state as { dashboardAction?: string } | null)?.dashboardAction ?? ''}|{search}</output>
}
function renderPalette(role: UserRole = 'doctora', modules: PaletteModule[] = allModules) {
  return render(<MemoryRouter initialEntries={['/']}><button type="button">Otro control</button><CommandPaletteTrigger modules={modules} role={role}/><Probe/></MemoryRouter>)
}
const openWithShortcut = () => fireEvent.keyDown(document, { key: 'k', ctrlKey: true })
const input = () => screen.getByRole('combobox', { name: 'Buscar pacientes, módulos o acciones' })
const location = () => screen.getByTestId('location').textContent

beforeEach(() => { vi.resetAllMocks() })
afterEach(() => { vi.useRealTimers() })

describe('Etapa 5.2 · paleta de comandos', () => {
  it('se abre con Ctrl + K y con el botón, enfoca la búsqueda y devuelve el foco al cerrar con Escape', async () => {
    renderPalette()
    const trigger = screen.getByRole('button', { name: 'Buscar en el sistema' })
    expect(trigger).toHaveAttribute('aria-keyshortcuts', 'Control+K')
    trigger.focus()
    openWithShortcut()
    expect(await screen.findByRole('dialog', { name: 'Buscar en el sistema' })).toBeInTheDocument()
    expect(document.activeElement).toBe(input())
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(document.activeElement).toBe(trigger)
    fireEvent.click(trigger)
    expect(await screen.findByRole('dialog', { name: 'Buscar en el sistema' })).toBeInTheDocument()
  })

  it('no se abre encima de otro diálogo modal (p. ej., un formulario con cambios)', () => {
    renderPalette()
    const modal = document.createElement('div')
    modal.setAttribute('aria-modal', 'true')
    document.body.append(modal)
    openWithShortcut()
    expect(screen.queryByRole('dialog', { name: 'Buscar en el sistema' })).not.toBeInTheDocument()
    modal.remove()
  })

  it('agrupa por categoría, navega con flechas y Enter, y las acciones abren el formulario existente sin guardar nada', async () => {
    renderPalette()
    openWithShortcut()
    const listbox = await screen.findByRole('listbox', { name: 'Resultados' })
    expect(within(listbox).getByRole('group', { name: 'Acciones rápidas' })).toBeInTheDocument()
    expect(within(listbox).getByRole('group', { name: 'Módulos' })).toBeInTheDocument()
    const options = within(listbox).getAllByRole('option')
    expect(options[0]).toHaveAttribute('aria-selected', 'true')
    expect(input()).toHaveAttribute('aria-activedescendant', options[0].id)
    fireEvent.keyDown(input(), { key: 'ArrowUp' })
    expect(within(listbox).getAllByRole('option').at(-1)).toHaveAttribute('aria-selected', 'true')
    fireEvent.keyDown(input(), { key: 'ArrowDown' })
    expect(within(listbox).getAllByRole('option')[0]).toHaveAttribute('aria-selected', 'true')
    fireEvent.change(input(), { target: { value: 'registrar paciente' } })
    expect(within(screen.getByRole('listbox')).getAllByRole('option')).toHaveLength(1)
    fireEvent.keyDown(input(), { key: 'Enter' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(location()).toBe('/pacientes|registrar-paciente|')
    expect(getPatients).not.toHaveBeenCalled()
  })

  it('busca módulos sin tildes y navega a la sección', async () => {
    renderPalette()
    openWithShortcut()
    fireEvent.change(await screen.findByRole('combobox'), { target: { value: 'CAJA' } })
    fireEvent.click(await screen.findByRole('option', { name: /^Caja/ }))
    expect(location()).toBe('/caja||')
  })

  it('espera antes de consultar, cancela la consulta anterior y abre el expediente', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const signals: AbortSignal[] = []
    vi.mocked(getPatients).mockImplementation(async (_params, signal) => { signals.push(signal!); return page([patient(1), patient(2)]) })
    renderPalette()
    openWithShortcut()
    fireEvent.change(input(), { target: { value: 'f' } })
    fireEvent.change(input(), { target: { value: 'fi' } })
    fireEvent.change(input(), { target: { value: 'fic' } })
    expect(screen.getByText('Buscando pacientes…')).toBeInTheDocument()
    expect(getPatients).not.toHaveBeenCalled()
    await act(async () => { vi.advanceTimersByTime(250) })
    expect(getPatients).toHaveBeenCalledTimes(1)
    expect(getPatients).toHaveBeenCalledWith({ buscar: 'fic' }, expect.any(AbortSignal))
    // Una consulta en curso se cancela si la búsqueda cambia.
    fireEvent.change(input(), { target: { value: 'fict' } })
    expect(signals[0].aborted).toBe(true)
    await act(async () => { vi.advanceTimersByTime(250) })
    expect(getPatients).toHaveBeenLastCalledWith({ buscar: 'fict' }, expect.any(AbortSignal))
    await act(async () => { await Promise.resolve() })
    const group = screen.getByRole('group', { name: 'Pacientes' })
    expect(within(group).getAllByRole('option')).toHaveLength(2)
    expect(within(screen.getByRole('listbox')).getAllByRole('option')[0]).toHaveTextContent('Paciente Ficticia 1')
    fireEvent.keyDown(input(), { key: 'ArrowDown' })
    fireEvent.keyDown(input(), { key: 'Enter' })
    expect(location()).toBe('/pacientes/patient-2||')
  })

  it('limita los resultados, ofrece ver todos en Pacientes y muestra el error con reintento', async () => {
    vi.mocked(getPatients).mockResolvedValueOnce(page(Array.from({ length: 6 }, (_, index) => patient(index + 1)), 28))
    renderPalette()
    openWithShortcut()
    fireEvent.change(input(), { target: { value: 'ficticia' } })
    const all = await screen.findByRole('option', { name: 'Ver los 28 resultados en Pacientes' }, { timeout: 2000 })
    expect(within(screen.getByRole('group', { name: 'Pacientes' })).getAllByRole('option')).toHaveLength(7)
    fireEvent.click(all)
    expect(location()).toBe('/pacientes||ficticia')
    vi.mocked(getPatients).mockRejectedValueOnce(new Error('sin conexión')).mockResolvedValueOnce(page([patient(9)]))
    openWithShortcut()
    fireEvent.change(await screen.findByRole('combobox'), { target: { value: 'otro' } })
    const alert = await screen.findByRole('alert', {}, { timeout: 2000 })
    expect(alert).toHaveTextContent('No fue posible buscar pacientes.')
    fireEvent.click(within(alert).getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('option', { name: /Paciente Ficticia 9/ }, { timeout: 2000 })).toBeInTheDocument()
  })

  it('la asistente no ve módulos ni acciones sin permiso', async () => {
    renderPalette('asistente', allModules.filter((module) => module.to !== '/caja'))
    openWithShortcut()
    const listbox = await screen.findByRole('listbox')
    const labels = within(listbox).getAllByRole('option').map((option) => option.textContent)
    expect(labels.some((label) => label?.startsWith('Registrar paciente'))).toBe(true)
    // Etapa 7.1 · backend 3a383c2: la asistente consulta la agenda y registra citas (rutas /agenda con rol doctora|asistente).
    for (const allowed of ['Programar cita', 'Agenda de hoy']) expect(labels.some((label) => label?.startsWith(allowed))).toBe(true)
    for (const hidden of ['Registrar actividad', 'Registrar egreso', 'Caja']) expect(labels.some((label) => label?.startsWith(hidden))).toBe(false)
  })

  it('un rol sin acceso a Pacientes no consulta pacientes', async () => {
    renderPalette('paciente', [])
    openWithShortcut()
    fireEvent.change(await screen.findByRole('combobox'), { target: { value: 'ficticia' } })
    await new Promise((done) => setTimeout(done, 350))
    expect(getPatients).not.toHaveBeenCalled()
    expect(screen.getByText('Sin resultados para «ficticia».')).toBeInTheDocument()
  })

  it('no guarda búsquedas, nombres ni cédulas en el almacenamiento del navegador', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    vi.mocked(getPatients).mockResolvedValue(page([patient(4)]))
    renderPalette()
    openWithShortcut()
    fireEvent.change(input(), { target: { value: '094' } })
    fireEvent.click(await screen.findByRole('option', { name: /Paciente Ficticia 4/ }, { timeout: 2000 }))
    expect(setItem).not.toHaveBeenCalled()
    const stored = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage })
    expect(stored).not.toMatch(/Ficticia|094/)
    setItem.mockRestore()
  })

  it('commandPalette.css solo declara clases propias', () => {
    const css = readFileSync(resolve('src/features/command-palette/commandPalette.css'), 'utf8')
    const selectors = [...css.matchAll(/(^|[\s,{}])\.([a-z][\w-]*)/g)].map((match) => match[2])
    expect(selectors.filter((name) => !name.startsWith('command-'))).toEqual([])
  })
})
