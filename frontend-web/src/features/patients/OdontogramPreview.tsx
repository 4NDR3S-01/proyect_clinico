import { ChevronLeft, ChevronRight, RefreshCw, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useOutletContext } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { ErrorState } from '../../components/states/ErrorState'
import { LoadingState } from '../../components/states/LoadingState'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { discardChangesOptions, useConfirmDialog } from '../../components/ui/useConfirmDialog'
import { Notice } from '../../components/ui/Notice'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { useAuth } from '../auth/authContext'
import { chartEditable, toothDrafts, mergeTooth, getOdontogram, saveOdontogram, deleteOdontogram, type JsonObject, type Odontogram } from './odontogramService'

class ChartConflictError extends Error { constructor() { super('Odontograma actualizado por otro usuario') } }
import { useClinicalUnsavedChanges } from './odontogramUnsavedChanges'
import { conditions, conditionOf, toothName, type Condition } from './odontogramDisplay'
import type { Patient } from './patientService'
import './clinical.css'

type Quadrant = { teeth: number[]; label: string; caption: string }
const upperRight: Quadrant = { teeth: [18, 17, 16, 15, 14, 13, 12, 11], label: 'Cuadrante 1, superior derecho', caption: '1 · Superior derecho' }
const upperLeft: Quadrant = { teeth: [21, 22, 23, 24, 25, 26, 27, 28], label: 'Cuadrante 2, superior izquierdo', caption: '2 · Superior izquierdo' }
const lowerRight: Quadrant = { teeth: [48, 47, 46, 45, 44, 43, 42, 41], label: 'Cuadrante 4, inferior derecho', caption: '4 · Inferior derecho' }
const lowerLeft: Quadrant = { teeth: [31, 32, 33, 34, 35, 36, 37, 38], label: 'Cuadrante 3, inferior izquierdo', caption: '3 · Inferior izquierdo' }
/** Orden visual de las dos arcadas (de la derecha a la izquierda del paciente), para el teclado y «anterior/siguiente». */
const upperRow = [...upperRight.teeth, ...upperLeft.teeth]
const lowerRow = [...lowerRight.teeth, ...lowerLeft.teeth]
const order = [...upperRow, ...lowerRow]
type ToothDraft = { condition: Condition; note: string }
const NOTE_LIMIT = 250

function ToothSymbol() {
  return <svg aria-hidden="true" className="clinical-tooth-icon" fill="none" viewBox="0 0 36 36">
    <path className="clinical-tooth-crown" d="M9.4 5.6c-3.4 1-4.8 4.9-3.8 9.2l2.7 10.8c.5 2 1.2 4.7 3.4 4.7 2.3 0 2.1-4.6 4.1-7.2.6-.8 1.6-.8 2.2 0 2 2.6 1.8 7.2 4.1 7.2 2.2 0 2.9-2.7 3.4-4.7l2.7-10.8c1-4.3-.4-8.2-3.8-9.2-2.5-.8-4.3.6-6.4.6s-3.9-1.4-6.4-.6Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8"/>
    <path d="M12 13.7c1.6 1.2 3.7 1.8 6 1.8s4.4-.6 6-1.8" stroke="currentColor" strokeLinecap="round" strokeWidth="1.4"/>
  </svg>
}

function ToothArch({ right, left, selected, drafts, saved, onSelect, onKey }: {
  right: Quadrant; left: Quadrant; selected: number; drafts: Record<number, ToothDraft>; saved: ReadonlySet<number>
  onSelect: (tooth: number) => void; onKey: (event: KeyboardEvent<HTMLButtonElement>, tooth: number) => void
}) {
  const renderTooth = (number: number) => {
    const condition = conditionOf(drafts[number]?.condition)
    const stateId = `tooth-${number}-state`
    return <button aria-describedby={stateId} aria-label={`Pieza ${number}`} aria-pressed={selected === number} className={['clinical-tooth', condition ? `clinical-tooth-${condition.id}` : '', selected === number ? 'is-selected' : '', saved.has(number) ? 'is-saved' : ''].filter(Boolean).join(' ')} data-tooth={number} key={number} onClick={() => onSelect(number)} onKeyDown={(event) => onKey(event, number)} tabIndex={selected === number ? 0 : -1} title={`${toothName(number)} · ${condition?.label ?? 'Sin evaluación'}`} type="button">
      <ToothSymbol/>
      <span className="clinical-tooth-number">{number}</span>
      <span aria-hidden="true" className="clinical-tooth-mark">{condition?.short ?? ''}</span>
      <span className="sr-only" id={stateId}>{condition?.label ?? 'Sin evaluación'}</span>
    </button>
  }
  const renderQuadrant = ({ teeth, label, caption }: Quadrant) => <div aria-label={label} className="clinical-quadrant" key={label} role="group">
    <p aria-hidden="true" className="clinical-quadrant-caption">{caption}</p>
    <div className="clinical-quadrant-teeth">{teeth.map(renderTooth)}</div>
  </div>
  return <div className="clinical-arch">{renderQuadrant(right)}{renderQuadrant(left)}</div>
}

export function OdontogramPreview() {
  const patient = useOutletContext<Patient>()
  const { user } = useAuth()
  const canWrite = user?.role === 'doctora'
  const [selected, setSelected] = useState(11)
  const [chart, setChart] = useState<Odontogram | null>(null)
  const [data, setData] = useState<Odontogram['datos']>({})
  const [baseline, setBaseline] = useState('{}')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [revision, setRevision] = useState(0)
  const [saved, setSaved] = useState<ReadonlySet<number>>(() => new Set())
  const pending = useRef(false)
  const epoch = useRef(0)
  const chartRef = useRef<HTMLDivElement>(null)
  const { confirm, dialog: confirmDialog } = useConfirmDialog()
  const drafts = toothDrafts(data)
  const baselineDrafts = toothDrafts(JSON.parse(baseline) as Odontogram['datos'])
  const dirty = JSON.stringify(data) !== baseline
  const formatSupported = chartEditable(data)
  const editable = canWrite && formatSupported && !busy
  const selectedDraft = drafts[selected] ?? { condition: undefined, note: '' }
  const changedTeeth = order.filter((tooth) => JSON.stringify(drafts[tooth] ?? null) !== JSON.stringify(baselineDrafts[tooth] ?? null))
  useClinicalUnsavedChanges(dirty || busy)

  useEffect(() => {
    const controller = new AbortController()
    const requestEpoch = epoch
    const generation = ++requestEpoch.current
    void getOdontogram(patient.id, controller.signal).then((record) => {
      if (generation !== epoch.current) return
      const next = record?.datos ?? {}
      setChart(record); setData(next); setBaseline(JSON.stringify(next)); setLoading(false)
    }, (cause: unknown) => {
      if (generation !== epoch.current) return
      setLoadError(isAxiosError(cause) && cause.response?.status === 404 ? 'Paciente no encontrado.' : 'No fue posible cargar el odontograma.'); setLoading(false)
    })
    return () => { ++requestEpoch.current; controller.abort() }
  }, [patient.id, revision])

  useEffect(() => {
    if (!saved.size) return
    const timer = window.setTimeout(() => setSaved(new Set()), 1600)
    return () => window.clearTimeout(timer)
  }, [saved])

  const updateDraft = (change: Partial<ToothDraft>) => {
    if (!editable) return
    setSuccess(null)
    setData((previous) => mergeTooth(previous as JsonObject, selected, { condition: drafts[selected]?.condition ?? 'pendiente', note: drafts[selected]?.note ?? '', ...change }))
  }

  const select = (tooth: number, focus = false) => {
    setSelected(tooth)
    if (focus) chartRef.current?.querySelector<HTMLButtonElement>(`[data-tooth="${tooth}"]`)?.focus()
  }

  /** Flechas: recorren la arcada; arriba y abajo cambian de arcada en la misma posición. Inicio y Fin van a los extremos. */
  const onToothKey = (event: KeyboardEvent<HTMLButtonElement>, tooth: number) => {
    const row = upperRow.includes(tooth) ? upperRow : lowerRow
    const index = row.indexOf(tooth)
    const target = ({
      ArrowRight: row[Math.min(index + 1, row.length - 1)],
      ArrowLeft: row[Math.max(index - 1, 0)],
      ArrowDown: lowerRow[index],
      ArrowUp: upperRow[index],
      Home: row[0],
      End: row[row.length - 1],
    } as Record<string, number | undefined>)[event.key]
    if (target === undefined) return
    event.preventDefault()
    select(target, true)
  }

  const mutate = async (remove: boolean) => {
    if (!canWrite || pending.current || (!remove && !chartEditable(data))) return
    pending.current = true; setBusy(true); setError(null); setSuccess(null)
    const generation = epoch.current
    const changed = changedTeeth
    try {
      const latest = await getOdontogram(patient.id)
      if (generation !== epoch.current) return
      // El backend reemplaza «datos» completo sin control de versión: se aborta si cambió desde la carga (evita perder piezas ajenas).
      if (latest?.id !== chart?.id || JSON.stringify(latest?.datos ?? {}) !== baseline) throw new ChartConflictError()
      if (remove) {
        const message = await deleteOdontogram(patient.id)
        if (generation !== epoch.current) return
        setChart(null); setData({}); setBaseline('{}'); setSuccess(message); setConfirmDelete(false)
      } else {
        if (!chartEditable(data)) return
        const record = await saveOdontogram(patient.id, data)
        if (generation !== epoch.current) return
        setChart(record); setData(record.datos); setBaseline(JSON.stringify(record.datos)); setSuccess('Odontograma guardado correctamente.'); setSaved(new Set(changed))
      }
    } catch (reason) {
      if (generation === epoch.current) setError(reason instanceof ChartConflictError
        ? 'Otra persona modificó este odontograma desde que lo abriste, así que no se guardó nada para no sobrescribir su trabajo. Tus cambios siguen disponibles: anótalos y usa «Consultar nuevamente» para ver la versión actual.'
        : 'No fue posible verificar el cambio. Tus cambios siguen disponibles; consulta nuevamente antes de repetir la operación.')
    } finally { pending.current = false; if (generation === epoch.current) setBusy(false) }
  }

  const reload = async () => {
    if (dirty && !(await confirm(discardChangesOptions('Hay cambios sin guardar en el odontograma. Si vuelves a consultarlo, se perderán.', 'Descartar y consultar')))) return
    setLoading(true); setError(null); setSuccess(null); setRevision((value) => value + 1)
  }
  const discard = async () => {
    if (!(await confirm(discardChangesOptions(`Se descartarán los cambios de ${changedTeeth.length === 1 ? '1 pieza' : `${changedTeeth.length} piezas`} y se recuperará el odontograma guardado.`)))) return
    setData(JSON.parse(baseline) as Odontogram['datos']); setError(null)
  }

  const marked = Object.keys(drafts).length
  const counts = conditions.map((condition) => ({ ...condition, total: Object.values(drafts).filter((draft) => draft.condition === condition.id).length }))
  const position = order.indexOf(selected)
  const previous = order[(position - 1 + order.length) % order.length]
  const next = order[(position + 1) % order.length]
  if (loading) return <LoadingState label="Cargando odontograma…" rows={6}/>
  if (loadError) return <ErrorState description={loadError} onRetry={() => { setLoading(true); setLoadError(null); setRevision((value) => value + 1) }}/>

  return <div className="clinical-odontogram">
    <div className="clinical-section-head">
      <div><h3 className="clinical-section-title">Odontograma</h3><p className="clinical-section-text">Selecciona una pieza para consultar o registrar su estado. Una pieza sin evaluación registrada no se considera sana.</p></div>
      {canWrite ? null : <StatusBadge tone="pending">Solo lectura</StatusBadge>}
    </div>

    <div aria-label="Leyenda y resumen del odontograma" className="clinical-legend" role="group">
      <p className="clinical-legend-total">{marked} {marked === 1 ? 'pieza marcada' : 'piezas marcadas'}</p>
      <ul className="clinical-legend-list">{counts.map(({ id, label, short, total }) => <li className={`clinical-legend-item clinical-tooth-${id}`} key={id}><span aria-hidden="true" className="clinical-legend-swatch">{short}</span>{label}<span className="clinical-legend-count">{total}</span></li>)}</ul>
    </div>

    <div className="clinical-odontogram-layout">
      <div className="odontogram-chart clinical-chart" ref={chartRef}>
        <div className="clinical-chart-head"><p className="clinical-chart-title">Dentición permanente · 32 piezas</p><p aria-hidden="true" className="clinical-orientation"><span>Derecha del paciente</span><span>Izquierda del paciente</span></p></div>
        <div aria-label="Arcada superior" className="clinical-arcade" role="group"><p aria-hidden="true" className="clinical-arcade-label">Arcada superior</p><ToothArch drafts={drafts} left={upperLeft} onKey={onToothKey} onSelect={select} right={upperRight} saved={saved} selected={selected}/></div>
        <div aria-label="Arcada inferior" className="clinical-arcade clinical-arcade-lower" role="group"><ToothArch drafts={drafts} left={lowerLeft} onKey={onToothKey} onSelect={select} right={lowerRight} saved={saved} selected={selected}/><p aria-hidden="true" className="clinical-arcade-label">Arcada inferior</p></div>
        <p className="clinical-chart-hint">Usa las flechas para moverte entre piezas.</p>
      </div>

      <aside aria-label={`Detalle de la pieza ${selected}`} className="clinical-tooth-panel">
        <div className="clinical-tooth-panel-head">
          <div className="min-w-0"><p className="admin-kicker">Pieza seleccionada</p><h4 className="clinical-tooth-panel-title">Pieza {selected}</h4><p className="clinical-tooth-panel-name">{toothName(selected)}</p></div>
          <div className="clinical-tooth-stepper"><button aria-label={`Pieza anterior, ${previous}`} className="clinical-icon-button" onClick={() => select(previous)} type="button"><ChevronLeft aria-hidden="true" size={18}/></button><button aria-label={`Pieza siguiente, ${next}`} className="clinical-icon-button" onClick={() => select(next)} type="button"><ChevronRight aria-hidden="true" size={18}/></button></div>
        </div>
        <p className="clinical-tooth-panel-status">{drafts[selected] ? 'Evaluación registrada para esta pieza.' : 'Sin evaluación registrada'}</p>
        <fieldset className="clinical-conditions" disabled={!editable}><legend className="clinical-field-label">Estado</legend><div className="clinical-condition-grid">{conditions.map(({ id, label, short }) => <label className={`clinical-condition clinical-tooth-${id}${selectedDraft.condition === id ? ' is-checked' : ''}`} key={id}><input checked={selectedDraft.condition === id} className="sr-only" name={`condition-${selected}`} onChange={() => updateDraft({ condition: id })} type="radio"/><span aria-hidden="true" className="clinical-legend-swatch">{short}</span>{label}</label>)}</div></fieldset>
        <div className="clinical-note">
          <label className="clinical-field-label" htmlFor={`tooth-note-${selected}`}>Observación</label>
          <textarea aria-describedby={`tooth-note-${selected}-count`} className="admin-input clinical-textarea" disabled={!editable} id={`tooth-note-${selected}`} maxLength={NOTE_LIMIT} onChange={(event) => updateDraft({ note: event.target.value })} placeholder="Anotación breve de esta pieza" rows={3} value={selectedDraft.note}/>
          <p className="clinical-counter" id={`tooth-note-${selected}-count`}>{selectedDraft.note.length}/{NOTE_LIMIT} caracteres</p>
        </div>
        {editable ? <Button onClick={() => updateDraft({ condition: 'pendiente', note: '' })} size="sm" variant="ghost">Marcar por evaluar</Button> : null}
      </aside>
    </div>

    {!formatSupported ? <Notice tone="warning">El odontograma contiene un formato anterior que se conserva íntegro. La edición gráfica no está disponible para este formato.</Notice> : null}
    {Object.keys(data).some((key) => key !== 'frontend_web_v1') ? <p className="clinical-section-text">Los datos de otros formatos se conservan sin interpretar.</p> : null}
    {error && !confirmDelete ? <Notice tone="error">{error}</Notice> : null}
    {success ? <Notice onDismiss={() => setSuccess(null)} tone="success">{success}</Notice> : null}

    {canWrite ? <div className={`clinical-actionbar${dirty ? ' is-dirty' : ''}`}>
      {dirty ? <p className="clinical-actionbar-status" role="status"><span aria-hidden="true" className="clinical-dirty-dot"/>Cambios sin guardar · {changedTeeth.length === 1 ? '1 pieza modificada' : `${changedTeeth.length} piezas modificadas`}</p> : <p className="clinical-actionbar-status">Sin cambios pendientes</p>}
      <div className="clinical-actionbar-buttons">
        <Button disabled={busy} onClick={() => { void reload() }} size="sm" variant="ghost"><RefreshCw aria-hidden="true" size={15}/>Consultar nuevamente</Button>
        {chart ? <Button disabled={busy} onClick={() => setConfirmDelete(true)} size="sm" variant="danger-outline"><Trash2 aria-hidden="true" size={15}/>Eliminar odontograma</Button> : null}
        {dirty ? <Button disabled={busy} onClick={() => { void discard() }} size="sm" variant="secondary">Descartar cambios</Button> : null}
        <Button disabled={!editable || !dirty} loading={busy && !confirmDelete} onClick={() => { void mutate(false) }} size="sm">{busy && !confirmDelete ? 'Guardando…' : 'Guardar odontograma'}</Button>
      </div>
    </div> : null}

    {confirmDelete ? <ConfirmDialog busy={busy} cancelLabel="Cancelar" confirmLabel="Confirmar eliminación" message={<>¿Eliminar el odontograma completo del paciente? Esta acción elimina también los datos de otros formatos y no se puede deshacer.{dirty ? ' Los cambios sin guardar se descartarán.' : ''}</>} onCancel={() => { if (!busy) { setConfirmDelete(false); setError(null) } }} onConfirm={() => { void mutate(true) }} title="Eliminar odontograma">{error ? <Notice className="mt-4" tone="error">{error}</Notice> : null}</ConfirmDialog> : null}
    {confirmDialog}
  </div>
}
