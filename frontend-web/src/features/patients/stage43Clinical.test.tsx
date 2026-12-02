import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AccessibleDialog } from '../../components/ui/AccessibleDialog'
import { useConfirmDialog } from '../../components/ui/useConfirmDialog'
import { apiClient } from '../../services/apiClient'
import { AuthContext } from '../auth/authContext'
import { ClinicalHistorySection } from '../clinical-history/ClinicalHistorySection'
import { createClinicalHistory, getClinicalHistoryByPatient, updateClinicalHistory, type ClinicalHistory } from '../clinical-history/clinicalHistoryService'
import { PatientEvidenceSection } from '../evidence/PatientEvidenceSection'
import { createPatientEvidence, getPatientEvidence } from '../evidence/evidenceService'
import { OdontogramPreview } from './OdontogramPreview'
import { toothName } from './odontogramDisplay'
import { getOdontogram, saveOdontogram, toothDrafts } from './odontogramService'
import { PatientDiagnosisSection } from './PatientDiagnosisSection'

vi.mock('./odontogramService', async (original) => ({ ...await original<typeof import('./odontogramService')>(), getOdontogram: vi.fn(), saveOdontogram: vi.fn(), deleteOdontogram: vi.fn() }))
vi.mock('../clinical-history/clinicalHistoryService', () => ({ getClinicalHistoryByPatient: vi.fn(), createClinicalHistory: vi.fn(), updateClinicalHistory: vi.fn() }))
vi.mock('../evidence/evidenceService', () => ({ getPatientEvidence: vi.fn(), createPatientEvidence: vi.fn(), updatePatientEvidence: vi.fn(), deletePatientEvidence: vi.fn(), getEvidenceFile: vi.fn() }))

const patientId = '11111111-1111-4111-8111-111111111111'
const patient = { id: patientId, codigo_paciente: '001', nombres: 'Paciente ficticio', cedula: '0999999999', telefono: null, direccion: null, fecha_nacimiento: null }
function withRole(node: React.ReactNode, role: 'doctora' | 'asistente' = 'doctora') {
  return render(<AuthContext.Provider value={{ status: 'authenticated', user: { id: 'u', name: 'Personal', username: 'personal', role, paciente_id: null, activo: true }, sessionError: null, login: async () => {}, logout: async () => {} }}><MemoryRouter><Routes><Route element={<Outlet context={patient}/>}><Route element={node} index/></Route></Routes></MemoryRouter></AuthContext.Provider>)
}
beforeEach(() => { vi.resetAllMocks(); apiClient.defaults.baseURL = 'http://api.test/api' })
afterEach(() => vi.restoreAllMocks())

describe('Etapa 4.3 · confirmación compartida', () => {
  function Harness({ onResult }: { onResult: (value: boolean) => void }) {
    const { confirm, dialog } = useConfirmDialog()
    const [open, setOpen] = useState(false)
    return <>
      <button onClick={() => setOpen(true)} type="button">Abrir formulario</button>
      {open ? <AccessibleDialog onClose={() => setOpen(false)} title="Formulario" titleId="form-title"><button onClick={() => { void confirm({ title: '¿Eliminar registro?', message: 'No se puede deshacer.', confirmLabel: 'Eliminar' }).then(onResult) }} type="button">Eliminar</button></AccessibleDialog> : null}
      {dialog}
    </>
  }

  it('enfoca la acción segura; Escape cancela solo el diálogo superior y nunca confirma', async () => {
    const onResult = vi.fn()
    render(<Harness onResult={onResult}/>)
    fireEvent.click(screen.getByRole('button', { name: 'Abrir formulario' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Formulario' })).getByRole('button', { name: 'Eliminar' }))
    const confirmation = screen.getByRole('alertdialog', { name: '¿Eliminar registro?' })
    expect(within(confirmation).getByRole('button', { name: 'Cancelar' })).toHaveFocus()
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(onResult).toHaveBeenCalledWith(false))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Formulario' })).toBeInTheDocument()
  })

  it('resuelve true solo con la acción de confirmar', async () => {
    const onResult = vi.fn()
    render(<Harness onResult={onResult}/>)
    fireEvent.click(screen.getByRole('button', { name: 'Abrir formulario' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Eliminar' }))
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Eliminar' }))
    await waitFor(() => expect(onResult).toHaveBeenCalledWith(true))
  })

  it('atrapa Tab en el diálogo superior (también con el foco fuera del panel) y devuelve el foco al cerrar cada capa', async () => {
    // jsdom no calcula el diseño: se simula que los controles son visibles.
    vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
    render(<Harness onResult={vi.fn()}/>)
    const opener = screen.getByRole('button', { name: 'Abrir formulario' })
    opener.focus(); fireEvent.click(opener)
    const form = screen.getByRole('dialog', { name: 'Formulario' })
    const trigger = within(form).getByRole('button', { name: 'Eliminar' })
    trigger.focus(); fireEvent.click(trigger)
    const confirmation = screen.getByRole('alertdialog', { name: '¿Eliminar registro?' })
    const [first, ...rest] = within(confirmation).getAllByRole('button')
    const last = rest[rest.length - 1]
    last.focus(); fireEvent.keyDown(document, { key: 'Tab' })
    expect(first).toHaveFocus()
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(last).toHaveFocus()
    ;(document.activeElement as HTMLElement).blur()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(confirmation).toContainElement(document.activeElement as HTMLElement)
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(trigger).toHaveFocus()
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(opener).toHaveFocus()
  })
})

describe('Etapa 4.3 · odontograma', () => {
  it('interpreta las observaciones nulas que devuelve Laravel y mantiene el odontograma editable', async () => {
    const datos = { frontend_web_v1: { teeth: { '16': { condition: 'caries', note: null }, '26': { condition: 'restauracion', note: 'Resina' } } } }
    expect(toothDrafts(datos)).toEqual({ '16': { condition: 'caries', note: '' }, '26': { condition: 'restauracion', note: 'Resina' } })
    vi.mocked(getOdontogram).mockResolvedValue({ id: 'o', paciente_id: patientId, datos })
    withRole(<OdontogramPreview/>)
    expect(await screen.findByText('2 piezas marcadas')).toBeInTheDocument()
    expect(screen.queryByText(/formato anterior/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Pieza 16' }))
    expect(screen.getByRole('radio', { name: 'Caries' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Caries' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Pieza 16' })).toHaveAccessibleDescription('Caries')
  })
  it('no sobrescribe una pieza guardada por otra persona: avisa del conflicto y conserva los cambios locales', async () => {
    const loaded = { frontend_web_v1: { teeth: { '16': { condition: 'caries', note: null } } } }
    const remote = { frontend_web_v1: { teeth: { '16': { condition: 'caries', note: null }, '21': { condition: 'ausente', note: 'Otra profesional' } } } }
    vi.mocked(getOdontogram).mockResolvedValueOnce({ id: 'o', paciente_id: patientId, datos: loaded }).mockResolvedValueOnce({ id: 'o', paciente_id: patientId, datos: remote })
    withRole(<OdontogramPreview/>)
    expect(await screen.findByText('1 pieza marcada')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Pieza 11' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Restauración' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar odontograma' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Otra persona modificó este odontograma')
    expect(alert).toHaveTextContent('Tus cambios siguen disponibles')
    expect(saveOdontogram).not.toHaveBeenCalled()
    expect(screen.getByRole('radio', { name: 'Restauración' })).toBeChecked()
    expect(screen.getByRole('button', { name: 'Guardar odontograma' })).toBeEnabled()
  })

  it('nombra la pieza según la numeración FDI y permite recorrerla con el teclado', async () => {
    expect(toothName(16)).toBe('Primer molar superior derecho')
    expect(toothName(38)).toBe('Tercer molar inferior izquierdo')
    expect(toothName(41)).toBe('Incisivo central inferior derecho')
    vi.mocked(getOdontogram).mockResolvedValue(null)
    withRole(<OdontogramPreview/>)
    const start = await screen.findByRole('button', { name: 'Pieza 11' })
    expect(start).toHaveAttribute('tabindex', '0')
    fireEvent.keyDown(start, { key: 'ArrowRight' })
    expect(screen.getByRole('button', { name: 'Pieza 21' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Pieza 21' })).toHaveFocus()
    fireEvent.keyDown(screen.getByRole('button', { name: 'Pieza 21' }), { key: 'ArrowDown' })
    expect(screen.getByRole('button', { name: 'Pieza 31' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.keyDown(screen.getByRole('button', { name: 'Pieza 31' }), { key: 'End' })
    expect(screen.getByRole('complementary', { name: 'Detalle de la pieza 38' })).toHaveTextContent('Tercer molar inferior izquierdo')
    fireEvent.click(screen.getByRole('button', { name: 'Pieza siguiente, 18' }))
    expect(screen.getByRole('button', { name: 'Pieza 18' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('descarta cambios solo tras confirmar y cuenta las piezas modificadas', async () => {
    const nativeConfirm = vi.spyOn(window, 'confirm')
    vi.mocked(getOdontogram).mockResolvedValue(null)
    withRole(<OdontogramPreview/>)
    await screen.findByText('Sin evaluación registrada')
    fireEvent.click(screen.getByRole('radio', { name: 'Caries' }))
    fireEvent.click(screen.getByRole('button', { name: 'Pieza 12' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Ausente' }))
    expect(screen.getByRole('status')).toHaveTextContent('Cambios sin guardar · 2 piezas modificadas')
    fireEvent.click(screen.getByRole('button', { name: 'Descartar cambios' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Seguir editando' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(screen.getByText('2 piezas marcadas')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Descartar cambios' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Descartar cambios' }))
    expect(await screen.findByText('0 piezas marcadas')).toBeInTheDocument()
    expect(saveOdontogram).not.toHaveBeenCalled()
    expect(nativeConfirm).not.toHaveBeenCalled()
  })

  it('resalta las piezas guardadas y confirma con un aviso descartable', async () => {
    vi.mocked(getOdontogram).mockResolvedValue(null)
    vi.mocked(saveOdontogram).mockResolvedValue({ id: 'o', paciente_id: patientId, datos: { frontend_web_v1: { teeth: { '11': { condition: 'sano', note: null } } } } } as never)
    withRole(<OdontogramPreview/>)
    await screen.findByText('Sin evaluación registrada')
    fireEvent.click(screen.getByRole('radio', { name: 'Sano' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar odontograma' }))
    expect(await screen.findByText('Odontograma guardado correctamente.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pieza 11' })).toHaveClass('is-saved')
    expect(screen.getByRole('radio', { name: 'Sano' })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }))
    expect(screen.queryByText('Odontograma guardado correctamente.')).not.toBeInTheDocument()
  })
})

describe('Etapa 4.3 · historial clínico', () => {
  const history: ClinicalHistory = { id: 'h', paciente_id: patientId, sexo: 'Femenino', lugar_nacimiento: null, antecedentes_enfermedades: 'Dato ficticio', cirugias: null, medicacion_actual: '  ' }

  it('muestra el estado, los apartados con contenido real y no repite la identidad del paciente', async () => {
    vi.mocked(getClinicalHistoryByPatient).mockResolvedValue(history)
    withRole(<ClinicalHistorySection/>)
    expect(await screen.findByText('2 de 5 apartados con información registrada.')).toBeInTheDocument()
    expect(screen.getByText('Registrado')).toBeInTheDocument()
    const aside = screen.getByRole('complementary', { name: 'Datos generales del paciente' })
    expect(aside).not.toHaveTextContent('0999999999')
    expect(within(screen.getByRole('region', { name: 'Medicación actual' })).getByText('No registrado')).toBeInTheDocument()
  })

  it('guarda con Ctrl + Enter sin enviar dos veces', async () => {
    vi.mocked(getClinicalHistoryByPatient).mockResolvedValue(history)
    let resolveUpdate: (value: typeof history) => void = () => {}
    vi.mocked(updateClinicalHistory).mockReturnValue(new Promise((resolveFn) => { resolveUpdate = resolveFn }))
    withRole(<ClinicalHistorySection/>)
    fireEvent.click(await screen.findByRole('button', { name: 'Editar historial' }))
    const form = screen.getByRole('form', { name: 'Editar historial clínico' })
    const field = within(form).getByLabelText('Cirugías')
    fireEvent.change(field, { target: { value: 'Extracción ficticia' } })
    fireEvent.keyDown(field, { key: 'Enter', ctrlKey: true })
    fireEvent.keyDown(field, { key: 'Enter', ctrlKey: true })
    await waitFor(() => expect(updateClinicalHistory).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(form).toHaveAttribute('aria-busy', 'true'))
    expect(field).toHaveAttribute('readonly')
    await act(async () => { resolveUpdate({ ...history, cirugias: 'Extracción ficticia' }) })
    expect(await screen.findByText('Historial clínico actualizado.')).toBeInTheDocument()
    expect(createClinicalHistory).not.toHaveBeenCalled()
  })
})

describe('Etapa 4.3 · evaluación clínica', () => {
  it('ordena los registros del más reciente al más antiguo y diferencia la observación', async () => {
    const base = { paciente_id: patientId, tipo: 'cita_medica', tratamiento: null }
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { data: [
      { ...base, id: 'a', fecha: '2026-10-01', hora_inicio: '09:00:00', diagnostico: 'Diagnóstico antiguo', observacion: null },
      { ...base, id: 'b', fecha: '2026-11-20', hora_inicio: '10:30:00', diagnostico: 'Diagnóstico reciente', observacion: 'Control en 15 días' },
    ] } })
    const view = render(<AuthContext.Provider value={{ status: 'authenticated', user: { id: 'u', name: 'D', username: 'd', role: 'doctora', paciente_id: null, activo: true }, sessionError: null, login: async () => {}, logout: async () => {} }}><MemoryRouter initialEntries={['/?apartado=diagnostico']}><Routes><Route element={<Outlet context={patient}/>}><Route element={<PatientDiagnosisSection/>} index/></Route></Routes></MemoryRouter></AuthContext.Provider>)
    const list = await screen.findByRole('list', { name: 'Historial de diagnósticos' })
    const items = within(list).getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('Diagnóstico reciente')
    expect(items[0]).toHaveTextContent('10:30')
    expect(items[1]).toHaveTextContent('Diagnóstico antiguo')
    expect(view.container.querySelector('.clinical-observation')).toHaveTextContent('Observación: Control en 15 días')
    expect(screen.getByText('2 registros de las citas médicas de este paciente, del más reciente al más antiguo.')).toBeInTheDocument()
  })
})

describe('Etapa 4.3 · evidencias', () => {
  const evidence = { id: 'e1', paciente_id: patientId, tipo: 'rx' as const, nombre_archivo: 'rx-ficticia.png', mime_type: 'image/png', tamano: 2048, descripcion: null, fecha: '2026-11-02' }

  it('valida el archivo al seleccionarlo, acepta arrastrar y soltar y no envía nada inválido', async () => {
    vi.mocked(getPatientEvidence).mockResolvedValue([])
    withRole(<PatientEvidenceSection/>)
    fireEvent.click(await screen.findByRole('button', { name: 'Registrar evidencia' }))
    const dialog = screen.getByRole('dialog', { name: 'Registrar evidencia clínica' })
    fireEvent.change(within(dialog).getByLabelText('Archivo'), { target: { files: [new File(['x'], 'nota.png', { type: 'text/plain' })] } })
    expect(within(dialog).getByRole('alert')).toHaveTextContent('JPG, PNG, WebP o PDF')
    const zone = within(dialog).getByText('Arrastra el archivo aquí o selecciónalo').closest('label') as HTMLElement
    fireEvent.dragOver(zone)
    expect(zone).toHaveClass('is-dragging')
    fireEvent.drop(zone, { dataTransfer: { files: [new File(['dato'], 'radiografia.pdf', { type: 'application/pdf' })] } })
    expect(within(dialog).getByText('radiografia.pdf')).toBeInTheDocument()
    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Quitar radiografia.pdf' }))
    expect(within(dialog).queryByText('radiografia.pdf')).not.toBeInTheDocument()
    expect(createPatientEvidence).not.toHaveBeenCalled()
  })

  it('muestra el progreso real de la subida y bloquea el diálogo mientras se procesa', async () => {
    vi.mocked(getPatientEvidence).mockResolvedValue([])
    let progress: ((fraction: number) => void) | undefined
    vi.mocked(createPatientEvidence).mockImplementation((_values, onProgress) => { progress = onProgress; return new Promise(() => {}) })
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    withRole(<PatientEvidenceSection/>)
    fireEvent.click(await screen.findByRole('button', { name: 'Registrar evidencia' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Archivo'), { target: { files: [new File(['dato'], 'rx.png', { type: 'image/png' })] } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar evidencia' }))
    await waitFor(() => expect(progress).toBeTypeOf('function'))
    act(() => progress?.(0.45))
    expect(within(dialog).getByRole('progressbar', { name: 'Progreso de la subida' })).toHaveAttribute('aria-valuenow', '45')
    act(() => progress?.(1))
    expect(within(dialog).getByText('Archivo enviado. Procesando en el servidor…')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Cerrar diálogo' })).toBeDisabled()
    expect(setItem).not.toHaveBeenCalled()
  })

  it('filtra la galería por tipo sin nuevas peticiones', async () => {
    vi.mocked(getPatientEvidence).mockResolvedValue([evidence, { ...evidence, id: 'e2', tipo: 'documento', nombre_archivo: 'consentimiento-ficticio.pdf', mime_type: 'application/pdf' }])
    withRole(<PatientEvidenceSection/>, 'asistente')
    const filters = await screen.findByRole('group', { name: 'Filtrar evidencias por tipo' })
    fireEvent.click(within(filters).getByRole('button', { name: /Documento/ }))
    const gallery = screen.getByRole('list', { name: 'Evidencias del paciente' })
    expect(within(gallery).getAllByRole('listitem')).toHaveLength(1)
    expect(gallery).toHaveTextContent('consentimiento-ficticio.pdf')
    expect(getPatientEvidence).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: 'Eliminar evidencia' })).not.toBeInTheDocument()
  })
})

describe('Etapa 4.3 · estilos', () => {
  it('clinical.css solo declara clases .clinical-* (y .odontogram-chart, que usan las pruebas)', () => {
    const css = readFileSync(resolve('src/features/patients/clinical.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '')
    const selectors = [...css.matchAll(/(^|})\s*([^@{}][^{}]*?)\s*\{/g)].map((match) => match[2].trim()).filter((selector) => !selector.startsWith('@'))
    expect(selectors.length).toBeGreaterThan(60)
    for (const rule of selectors) for (const part of rule.split(',')) expect(part.trim()).toMatch(/^\.(clinical-|odontogram-chart)/)
  })
})
