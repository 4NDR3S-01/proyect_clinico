import { AxiosError, AxiosHeaders } from 'axios'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { MemoryRouter, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { takeClinicalViewState } from '../../services/clinicalViewState'
import { getAllActivities, type Activity } from '../activities/activityService'
import { AuthContext } from '../auth/authContext'
import type { UserRole } from '../auth/authService'
import { getClinicalHistoryByPatient } from '../clinical-history/clinicalHistoryService'
import { getPatientEvidence, type Evidence } from '../evidence/evidenceService'
import { getOdontogram } from './odontogramService'
import { getPatientClinicalAppointments, type ClinicalAppointment } from './patientAppointments'
import { PatientPrintView } from './PatientPrintView'
import { PatientSummarySection } from './PatientSummarySection'
import { buildTimeline, completedAppointments, upcomingAppointments } from './patientSummary'
import type { Patient } from './patientService'
import { collectedActivities } from '../../test/laravelPage'

// Etapas 5.3, 5.4 y 5.5: resumen del expediente, acción contextual y expediente imprimible.
vi.mock('./patientAppointments', () => ({ getPatientClinicalAppointments: vi.fn(), patientAppointmentsKey: (id: string) => ['agenda', 'patient-clinical-appointments', id] }))
vi.mock('../clinical-history/clinicalHistoryService', () => ({ getClinicalHistoryByPatient: vi.fn() }))
vi.mock('../evidence/evidenceService', () => ({ getPatientEvidence: vi.fn() }))
vi.mock('../activities/activityService', () => ({ getAllActivities: vi.fn() }))
vi.mock('./odontogramService', async (importOriginal) => ({ ...(await importOriginal<typeof import('./odontogramService')>()), getOdontogram: vi.fn() }))

const patient: Patient = { id: '11111111-1111-4111-8111-111111111111', codigo_paciente: '002', nombres: 'Paciente Ficticia Resumen', cedula: '0900000011', telefono: '0990000011', direccion: 'Dirección ficticia', fecha_nacimiento: '1990-01-15', foto_perfil_url: null }
const appointment = (id: string, fecha: string, estado: ClinicalAppointment['estado'], extra: Partial<ClinicalAppointment> = {}): ClinicalAppointment => ({ id, paciente_id: patient.id, tipo: 'cita_medica', fecha, hora_inicio: '09:00:00', hora_fin: '09:30:00', estado, diagnostico: null, tratamiento: null, observacion: null, ...extra })
const appointments = [
  appointment('a-future', '2099-01-10', 'programada'),
  appointment('a-done', '2026-11-03', 'completada', { diagnostico: 'Diagnóstico ficticio A', tratamiento: 'Tratamiento ficticio A', observacion: 'Observación ficticia' }),
  appointment('a-cancel', '2026-11-18', 'cancelada'),
]
const activities: Activity[] = [{ id: 'act-1', paciente_id: patient.id, fecha: '2026-11-03', actividad: 'Limpieza ficticia', precio: '20.00', paciente: { codigo_paciente: '002', nombres: patient.nombres } }]
const evidence: Evidence[] = [{ id: 'ev-1', paciente_id: patient.id, tipo: 'rx', nombre_archivo: 'rx-ficticia.png', mime_type: 'image/png', tamano: 70, descripcion: 'Radiografía ficticia', fecha: '2026-11-30' }]
const history = { id: 'h-1', paciente_id: patient.id, sexo: 'Femenino', lugar_nacimiento: 'Guayaquil', antecedentes_enfermedades: 'Antecedente ficticio', cirugias: null, medicacion_actual: null }
const odontogram = { id: 'o-1', paciente_id: patient.id, datos: { frontend_web_v1: { teeth: { 16: { condition: 'caries', note: 'Nota ficticia' }, 11: { condition: 'sano', note: '' } } } } }
const notFound = () => new AxiosError('Not found', 'ERR_BAD_REQUEST', undefined, undefined, { status: 404, statusText: 'Not Found', data: {}, headers: {}, config: { headers: new AxiosHeaders() } })

function Shell() { return <Outlet context={patient}/> }
function Probe() { const location = useLocation(); return <output data-testid="location">{location.pathname}|{(location.state as { dashboardAction?: string } | null)?.dashboardAction ?? ''}</output> }
function renderAt(path: 'resumen' | 'imprimir', role: UserRole = 'doctora') {
  return render(<AuthContext.Provider value={{ status: 'authenticated', user: { id: 'staff-1', name: 'Personal Ficticio', username: 'personal', role, paciente_id: null, activo: true }, sessionError: null, login: async () => {}, logout: async () => {} }}>
    <MemoryRouter initialEntries={[`/pacientes/${patient.id}/${path}`]}><Routes>
      <Route element={<Shell/>} path="/pacientes/:patientId"><Route element={<PatientSummarySection/>} path="resumen"/><Route element={<PatientPrintView/>} path="imprimir"/></Route>
      <Route element={<Probe/>} path="*"/>
    </Routes></MemoryRouter>
  </AuthContext.Provider>)
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(getPatientClinicalAppointments).mockResolvedValue(appointments)
  vi.mocked(getClinicalHistoryByPatient).mockResolvedValue(history)
  vi.mocked(getAllActivities).mockResolvedValue(collectedActivities(activities))
  vi.mocked(getPatientEvidence).mockResolvedValue(evidence)
  vi.mocked(getOdontogram).mockResolvedValue(odontogram)
})
afterEach(() => { vi.restoreAllMocks() })

describe('Etapa 5.3 · reglas del resumen', () => {
  it('separa próximas citas y consultas realizadas y ordena la línea de tiempo sin inventar registros', () => {
    expect(upcomingAppointments(appointments, '2026-12-01').map((record) => record.id)).toEqual(['a-future'])
    expect(completedAppointments(appointments).map((record) => record.id)).toEqual(['a-done'])
    const timeline = buildTimeline({ appointments, activities, evidence })
    expect(timeline.map((event) => event.id)).toEqual(['cita-a-future', 'evidencia-ev-1', 'cita-a-cancel', 'cita-a-done', 'actividad-act-1'])
    expect(timeline.find((event) => event.id === 'cita-a-done')).toMatchObject({ title: 'Consulta realizada', detail: 'Diagnóstico: Diagnóstico ficticio A' })
    expect(buildTimeline({})).toEqual([])
  })
})

describe('Etapa 5.3 · Resumen del paciente', () => {
  it('carga por fases y muestra el estado real de cada registro', async () => {
    let releaseHistory: (value: typeof history) => void = () => {}
    vi.mocked(getClinicalHistoryByPatient).mockReturnValue(new Promise((done) => { releaseHistory = done }))
    renderAt('resumen')
    await waitFor(() => expect(getPatientClinicalAppointments).toHaveBeenCalledTimes(1))
    // Fase 2 en espera: no se lanzan todas las consultas a la vez.
    expect(getAllActivities).not.toHaveBeenCalled()
    expect(getPatientEvidence).not.toHaveBeenCalled()
    expect(getOdontogram).not.toHaveBeenCalled()
    releaseHistory(history)
    expect(await screen.findByText('Registrada · 3 de 5 campos con información.')).toBeInTheDocument()
    expect(await screen.findByText('Registrado · 2 piezas anotadas (1 sano, 1 caries).')).toBeInTheDocument()
    expect(await screen.findByText('1 archivo: 1 radiografía.')).toBeInTheDocument()
    expect(getAllActivities).toHaveBeenCalledWith({ codigo_paciente: '002' }, expect.any(AbortSignal))
    const upcoming = screen.getByRole('region', { name: 'Próximas citas' })
    expect(within(upcoming).getByText(/10 de enero de 2099/)).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Últimas consultas' })).getByText('Diagnóstico: Diagnóstico ficticio A')).toBeInTheDocument()
    const timeline = await screen.findByRole('list', { name: /orden cronológico/ })
    expect(within(timeline).getAllByRole('listitem')).toHaveLength(5)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText('No incluye interpretaciones ni alertas automáticas.', { exact: false })).toBeInTheDocument()
  })

  it('distingue no registrado, error con reintento y no disponible para el rol', async () => {
    vi.mocked(getClinicalHistoryByPatient).mockRejectedValue(notFound())
    vi.mocked(getOdontogram).mockResolvedValue(null)
    vi.mocked(getPatientEvidence).mockRejectedValueOnce(new Error('sin conexión')).mockResolvedValue([])
    renderAt('resumen', 'asistente')
    expect(await screen.findByText('No registrada.')).toBeInTheDocument()
    expect(await screen.findByText('No registrado.')).toBeInTheDocument()
    expect(screen.getAllByText('No disponible para tu rol.')).toHaveLength(3)
    expect(getPatientClinicalAppointments).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Programar cita' })).not.toBeInTheDocument()
    const error = await screen.findByText(/No fue posible consultar las evidencias/)
    fireEvent.click(within(error.closest('p')!).getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Sin evidencias registradas.')).toBeInTheDocument()
    expect(screen.getByText('Las citas médicas no se incluyen porque no están disponibles para tu rol.')).toBeInTheDocument()
  })

  it('5.4 · «Programar cita» abre el formulario existente de la Agenda con el paciente, solo en memoria', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    renderAt('resumen')
    fireEvent.click(await screen.findByRole('button', { name: 'Programar cita' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/agenda|programar-cita')
    expect(takeClinicalViewState('agenda.prefillPatient')).toEqual({ id: patient.id, codigo_paciente: '002', nombres: patient.nombres, registrado: true })
    expect(takeClinicalViewState('agenda.prefillPatient')).toBeUndefined()
    expect(setItem).not.toHaveBeenCalled()
  })
})

describe('Etapa 5.5 · Expediente imprimible', () => {
  it('solo consulta las secciones marcadas y oculta los datos de contacto por defecto', async () => {
    renderAt('imprimir')
    const doc = await screen.findByRole('article', { name: 'Vista previa' })
    expect(await within(doc).findByText('Antecedente ficticio')).toBeInTheDocument()
    expect(within(doc).queryByText('0990000011')).not.toBeInTheDocument()
    expect(getPatientEvidence).not.toHaveBeenCalled()
    expect(getAllActivities).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('checkbox', { name: /Datos de contacto/ }))
    expect(within(doc).getByText('0990000011')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('checkbox', { name: /Listado de evidencias/ }))
    expect(await within(doc).findByText('rx-ficticia.png (70 bytes)')).toBeInTheDocument()
    expect(getPatientEvidence).toHaveBeenCalledTimes(1)
    expect(within(doc).getByText(/No incluye firma ni sello profesional/)).toBeInTheDocument()
    expect(within(doc).getAllByText('No registrado')).toHaveLength(2)
    expect(within(doc).getByText(/16 · Primer molar superior derecho/)).toBeInTheDocument()
  })

  it('espera a las consultas, avisa de secciones incompletas y solo imprime al confirmar', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    vi.mocked(getOdontogram).mockRejectedValue(new Error('sin conexión'))
    renderAt('imprimir')
    const button = screen.getByRole('button', { name: /Preparando|Imprimir/ })
    expect(button).toBeDisabled()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Imprimir' })).toBeEnabled())
    const doc = screen.getByRole('article', { name: 'Vista previa' })
    expect(within(doc).getByText(/No se pudo consultar esta sección/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Imprimir' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Hay secciones incompletas' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(print).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Imprimir' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Imprimir igualmente' }))
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1))
    expect(within(doc).getByRole('note')).toHaveTextContent('Documento incompleto: no se pudo consultar Odontograma.')
    expect(document.title).toMatch(/^Expediente 002 · \d{4}-\d{2}-\d{2}$/)
    expect(document.title).not.toContain(patient.nombres)
  })

  it('la asistente no puede incluir secciones exclusivas de la doctora', async () => {
    renderAt('imprimir', 'asistente')
    await screen.findByRole('article', { name: 'Vista previa' })
    expect(screen.queryByRole('checkbox', { name: /Diagnósticos y tratamientos/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: /Historial de citas/ })).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Imprimir' })).toBeEnabled())
    expect(getPatientClinicalAppointments).not.toHaveBeenCalled()
  })

  it('las hojas de estilo nuevas solo declaran clases propias y la impresión oculta la aplicación', () => {
    const print = readFileSync(resolve('src/features/patients/patientPrint.css'), 'utf8')
    const summary = readFileSync(resolve('src/features/patients/patientSummary.css'), 'utf8')
    const own = (css: string, prefix: string, allowed: string[] = []) => [...css.matchAll(/(^|[\s,{}(])\.([a-z][\w-]*)/g)].map((match) => match[2]).filter((name) => !name.startsWith(prefix) && !allowed.includes(name))
    expect(own(summary, 'summary-', ['min-w-0', 'is-ok', 'is-partial'])).toEqual([])
    expect(own(print, 'record-print-', ['admin-header', 'patients-record', 'patients-back', 'admin-shell', 'is-fixed'])).toEqual([])
    expect(print).toMatch(/@page \{ size: A4/)
  })

  // Etapa 7.1 · GET /actividades paginado: si el recorrido no trae todas las páginas, el expediente nunca se presenta completo.
  it('7.1 · el resumen declara parcial la línea de tiempo cuando faltan actividades', async () => {
    vi.mocked(getAllActivities).mockResolvedValue(collectedActivities(activities, { total: 1500, complete: false }))
    renderAt('resumen')
    expect(await screen.findByText(new RegExp(`Línea de tiempo parcial: se muestran ${activities.length} de 1500 actividades`))).toBeInTheDocument()
  })

  it('7.1 · la impresión marca las actividades parciales y exige confirmar «documento incompleto»', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    vi.mocked(getAllActivities).mockResolvedValue(collectedActivities(activities, { total: 1500, complete: false }))
    renderAt('imprimir')
    fireEvent.click(await screen.findByRole('checkbox', { name: /Actividades/ }))
    const doc = screen.getByRole('article', { name: 'Vista previa' })
    expect(await within(doc).findByText(new RegExp(`Información parcial: se incluyen ${activities.length} de 1500 actividades`))).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Imprimir' })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: 'Imprimir' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Hay secciones incompletas' })
    expect(dialog).toHaveTextContent(`Actividades (parcial: ${activities.length} de 1500)`)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Imprimir igualmente' }))
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1))
    expect(within(doc).getByRole('note')).toHaveTextContent(`Actividades (parcial: ${activities.length} de 1500)`)
  })
})
