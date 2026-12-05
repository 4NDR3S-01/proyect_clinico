import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearClinicalQueries } from '../services/clinicalQuery'
import { clearClinicalViewState } from '../services/clinicalViewState'
import { UsersPage } from './assistant/UsersPage'
import { deactivateAssistant, getAssistants } from './assistant/assistantService'
import { SystemActivityPage } from './audit/SystemActivityPage'
import { getRecordedActions } from './audit/auditService'
import { CatalogPage } from './catalog/CatalogPage'
import { createService, deleteService, getCategories, getServices, updateService } from './catalog/catalogService'
import { laravelPage } from '../test/laravelPage'

vi.mock('./catalog/catalogService', () => ({ getCategories: vi.fn(), getServices: vi.fn(), createCategory: vi.fn(), updateCategory: vi.fn(), setCategoryActive: vi.fn(), createService: vi.fn(), updateService: vi.fn(), setServiceActive: vi.fn(), deleteService: vi.fn() }))
vi.mock('./assistant/assistantService', () => ({ getAssistants: vi.fn(), createAssistant: vi.fn(), activateAssistant: vi.fn(), deactivateAssistant: vi.fn(), changeAssistantPassword: vi.fn(), deleteAssistant: vi.fn() }))
vi.mock('./assistant/patientAccountsService', () => ({ getPatientAccounts: vi.fn() }))
vi.mock('./audit/auditService', () => ({ getRecordedActions: vi.fn(), getRecordedSessions: vi.fn(), hideRecordedAction: vi.fn() }))

const ortho = { id: 'c1', nombre: 'Ortodoncia', activo: true }
const old = { id: 'c2', nombre: 'Estética', activo: false }
const brackets = { id: 's1', categoria_id: 'c1', nombre: 'Brackets metálicos', descripcion: 'Colocación de brackets', imagen: null, precio: '450.00', duracion_minutos: 60, activo: true, categoria: ortho }
const whitening = { id: 's2', categoria_id: 'c2', nombre: 'Blanqueamiento', descripcion: 'Aclarado dental', imagen: null, precio: null, duracion_minutos: null, activo: false, categoria: old }
const renderCatalog = () => render(<MemoryRouter><CatalogPage/></MemoryRouter>)

beforeEach(() => {
  clearClinicalQueries(); clearClinicalViewState(); vi.resetAllMocks()
  vi.mocked(getCategories).mockResolvedValue([ortho, old])
  vi.mocked(getServices).mockResolvedValue([brackets, whitening])
})

describe('Etapa 4.6 · Mis servicios', () => {
  it('resume el catálogo, muestra precio, duración y estado, y filtra sin nuevas peticiones', async () => {
    renderCatalog()
    expect(await screen.findByText('Brackets metálicos')).toBeInTheDocument()
    const summary = screen.getByText('Categorías activas').closest('dl') as HTMLElement
    expect(summary).toHaveTextContent('Servicios2Activos1Categorías activas1')
    expect(screen.getByText('$450.00')).toBeInTheDocument()
    expect(screen.getByText('60 min')).toBeInTheDocument()
    expect(screen.getByText('Sin precio')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Categorías' })).getAllByText('1 servicio')).toHaveLength(2)
    fireEvent.click(within(screen.getByRole('group', { name: 'Estado del servicio' })).getByRole('button', { name: 'Inactivos' }))
    expect(screen.queryByText('Brackets metálicos')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Mostrando 1 de 2 servicios recibidos.')
    fireEvent.click(within(screen.getByRole('group', { name: 'Estado del servicio' })).getByRole('button', { name: 'Todos' }))
    fireEvent.change(screen.getByLabelText('Buscar servicio'), { target: { value: 'estetica' } })
    expect(screen.getByText('Blanqueamiento')).toBeInTheDocument()
    expect(screen.queryByText('Brackets metálicos')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Buscar servicio'), { target: { value: 'zzz' } })
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
    expect(screen.getByText('Brackets metálicos')).toBeInTheDocument()
    expect(getServices).toHaveBeenCalledTimes(1)
  })

  it('valida el servicio en el diálogo antes de enviar y publica el contrato exacto una sola vez', async () => {
    let finish: (value: typeof brackets) => void = () => {}
    vi.mocked(createService).mockImplementation(() => new Promise((done) => { finish = done }))
    renderCatalog()
    await screen.findByText('Brackets metálicos')
    const trigger = screen.getByRole('button', { name: 'Nuevo servicio' })
    fireEvent.click(trigger)
    const form = screen.getByRole('form', { name: 'Datos del servicio' })
    expect(within(form).getByLabelText(/Categoría/)).toHaveFocus()
    expect(within(form).queryByRole('option', { name: 'Estética' })).not.toBeInTheDocument()
    fireEvent.change(within(form).getByLabelText(/Precio/), { target: { value: '10.555' } })
    fireEvent.change(within(form).getByLabelText(/Duración/), { target: { value: '0' } })
    fireEvent.submit(form)
    expect(createService).not.toHaveBeenCalled()
    expect(form).toHaveTextContent('Selecciona una categoría.')
    expect(form).toHaveTextContent('El nombre es obligatorio.')
    expect(form).toHaveTextContent('máximo dos decimales')
    expect(form).toHaveTextContent('mayor que 0')
    expect(within(form).getByLabelText(/Categoría/)).toHaveAttribute('aria-invalid', 'true')
    fireEvent.change(within(form).getByLabelText(/Categoría/), { target: { value: 'c1' } })
    fireEvent.change(within(form).getByLabelText(/Nombre/), { target: { value: ' Retenedor ' } })
    fireEvent.change(within(form).getByLabelText(/Descripción/), { target: { value: 'Retenedor fijo' } })
    fireEvent.change(within(form).getByLabelText(/Precio/), { target: { value: '80.5' } })
    fireEvent.change(within(form).getByLabelText(/Duración/), { target: { value: '30' } })
    fireEvent.submit(form); fireEvent.submit(form)
    expect(createService).toHaveBeenCalledExactlyOnceWith({ categoria_id: 'c1', nombre: 'Retenedor', descripcion: 'Retenedor fijo', imagen: null, precio: 80.5, duracion_minutos: 30 })
    expect(within(form).getByRole('button', { name: 'Guardando…' })).toBeDisabled()
    finish(brackets)
    expect(await screen.findByText('Servicio creado.')).toBeInTheDocument()
    expect(screen.queryByRole('form', { name: 'Datos del servicio' })).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('protege los cambios sin guardar al cerrar la edición y conserva la categoría inactiva del servicio', async () => {
    vi.mocked(updateService).mockResolvedValue(whitening)
    renderCatalog()
    await screen.findByText('Blanqueamiento')
    fireEvent.click(screen.getByRole('button', { name: 'Editar Blanqueamiento' }))
    const form = screen.getByRole('form', { name: 'Datos del servicio' })
    expect(within(form).getByRole('option', { name: 'Estética (inactiva)' })).toBeInTheDocument()
    fireEvent.change(within(form).getByLabelText(/Nombre/), { target: { value: 'Blanqueamiento LED' } })
    fireEvent.keyDown(document, { key: 'Escape' })
    const discard = await screen.findByRole('alertdialog', { name: '¿Descartar los cambios?' })
    fireEvent.click(within(discard).getByRole('button', { name: 'Seguir editando' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(within(form).getByLabelText(/Nombre/)).toHaveValue('Blanqueamiento LED')
    fireEvent.submit(form)
    await waitFor(() => expect(updateService).toHaveBeenCalledExactlyOnceWith('s2', { categoria_id: 'c2', nombre: 'Blanqueamiento LED', descripcion: 'Aclarado dental', imagen: null, precio: null, duracion_minutos: null }))
  })

  it('confirma la eliminación con el diálogo compartido; cancelar no elimina', async () => {
    vi.mocked(deleteService).mockResolvedValue('Servicio eliminado.')
    renderCatalog()
    await screen.findByText('Brackets metálicos')
    fireEvent.click(screen.getAllByRole('button', { name: 'Eliminar' })[0])
    const dialog = screen.getByRole('alertdialog', { name: 'Eliminar servicio' })
    expect(dialog).toHaveTextContent('Brackets metálicos')
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toHaveFocus()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    expect(deleteService).not.toHaveBeenCalled()
  })
})

describe('Etapa 4.6 · Usuarios', () => {
  it('resume las cuentas por estado y diferencia rol y estado sin depender solo del color', async () => {
    const base = { email: null, role: 'asistente' as const }
    vi.mocked(getAssistants).mockResolvedValue([{ ...base, id: 'a1', name: 'Ana Ficticia', username: 'ana', activo: true }, { ...base, id: 'a2', name: 'Berta Ficticia', username: 'berta', activo: false }])
    vi.mocked(deactivateAssistant).mockResolvedValue()
    render(<UsersPage/>)
    const list = await screen.findByRole('list', { name: 'Cuentas de asistentes' })
    expect(screen.getByText('Inactivas').closest('dl')).toHaveTextContent('Asistentes2Activas1Inactivas1')
    const rows = within(list).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('AsistenteActiva')
    expect(rows[1]).toHaveClass('is-inactive')
    expect(rows[1]).toHaveTextContent('Inactiva')
    expect(rows[1]).toHaveTextContent('Correo no registrado')
    expect(screen.getByRole('region', { name: 'Cuentas del portal de pacientes' })).toBeInTheDocument()
    fireEvent.click(within(rows[0]).getByRole('button', { name: 'Desactivar' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Confirmar' }))
    expect(await screen.findByText('Cuenta de asistente desactivada.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }))
    await waitFor(() => expect(screen.queryByText('Cuenta de asistente desactivada.')).not.toBeInTheDocument())
  })
})

describe('Etapa 4.6 · Configuración y auditoría', () => {
  it('busca y filtra por módulo dentro de la consulta sin pedir más datos, y permite quitar la fecha', async () => {
    const base = { user_id: 'u', rol: 'doctora', detalle: null, visible: true }
    vi.mocked(getRecordedActions).mockResolvedValue(laravelPage([
      { ...base, id: '1', usuario: 'Doctora', modulo: 'agenda', accion: 'crear', created_at: '2026-11-30 10:05:00' },
      { ...base, id: '2', usuario: 'Asistente', rol: 'asistente', modulo: 'pacientes', accion: 'actualizar', detalle: 'Teléfono ficticio', created_at: '2026-11-30 11:15:00' },
    ]))
    render(<MemoryRouter><SystemActivityPage/></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: /Actividad del sistema/ }))
    expect(await screen.findByText('agenda · crear')).toBeInTheDocument()
    expect(screen.getByText('11:15')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Módulo'), { target: { value: 'pacientes' } })
    expect(screen.queryByText('agenda · crear')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Mostrando 1 de 2 registros de esta página.')
    fireEvent.change(screen.getByLabelText('Módulo'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Buscar en los registros'), { target: { value: 'telefono' } })
    expect(screen.getByText('pacientes · actualizar')).toBeInTheDocument()
    expect(screen.queryByText('agenda · crear')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Buscar en los registros'), { target: { value: 'zzz' } })
    expect(screen.getByText('Ningún registro coincide con la búsqueda.')).toBeInTheDocument()
    expect(getRecordedActions).toHaveBeenCalledTimes(1)
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2026-11-30' } })
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar fecha' }))
    await waitFor(() => expect(getRecordedActions).toHaveBeenLastCalledWith({ fecha: '2026-11-30', page: 1 }, expect.any(AbortSignal)))
    expect(screen.getByText('Registros del 30/11/2026')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Quitar fecha' }))
    // Sin fecha se reutiliza la consulta ya recibida (misma clave): no hace falta otra petición.
    expect(screen.getByLabelText('Fecha')).toHaveValue('')
    expect(await screen.findByText('Registros más recientes')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Quitar fecha' })).not.toBeInTheDocument()
  })
})

describe('Etapa 4.6 · estilos aislados', () => {
  it.each([['catalog/catalog.css', 'catalog-'], ['assistant/users.css', 'users-'], ['audit/audit.css', 'audit-']])('%s solo declara clases raíz propias', (file, prefix) => {
    const source = readFileSync(resolve(__dirname, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const roots = [...source.matchAll(/(?:^|[{}])\s*([^{}@]+?)\s*\{/g)].flatMap((match) => match[1].split(',')).map((selector) => /\.([a-zA-Z][\w-]*)/.exec(selector.trim())?.[1]).filter((name): name is string => Boolean(name))
    expect(roots.length).toBeGreaterThan(0)
    expect(roots.filter((name) => !name.startsWith(prefix))).toEqual([])
  })
})
