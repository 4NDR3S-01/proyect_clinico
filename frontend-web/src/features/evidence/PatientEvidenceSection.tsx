import { isAxiosError } from 'axios'
import { Download, ExternalLink, Eye, FileText, Images, Pencil, Plus, ScanLine, Trash2, UploadCloud, X, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react'
import { useOutletContext } from 'react-router-dom'
import { EmptyState } from '../../components/states/EmptyState'
import { ErrorState } from '../../components/states/ErrorState'
import { LoadingState } from '../../components/states/LoadingState'
import { AccessibleDialog } from '../../components/ui/AccessibleDialog'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { discardChangesOptions, useConfirmDialog } from '../../components/ui/useConfirmDialog'
import { Notice } from '../../components/ui/Notice'
import { markClinicalQueriesStale, useClinicalQuery } from '../../services/clinicalQuery'
import { formatDate, formatFileSize } from '../../utils/displayFormat'
import { useAuth } from '../auth/authContext'
import { useClinicalUnsavedChanges } from '../patients/odontogramUnsavedChanges'
import type { Patient } from '../patients/patientService'
import { getEvidenceFile, createPatientEvidence, deletePatientEvidence, getPatientEvidence, updatePatientEvidence, type Evidence, type EvidenceType } from './evidenceService'
import '../patients/clinical.css'

type Dialog = { kind: 'create' } | { kind: 'edit' | 'delete'; record: Evidence }
type FormValues = { tipo: EvidenceType; descripcion: string | null; fecha: string; archivo: File | null }
type Upload = { phase: 'sending'; fraction: number | null } | { phase: 'processing' }
const evidenceTypes: Record<EvidenceType, { label: string; icon: LucideIcon }> = {
  rx: { label: 'Radiografía', icon: ScanLine },
  caso_clinico: { label: 'Caso clínico', icon: Images },
  documento: { label: 'Documento', icon: FileText },
}
const typeOrder: EvidenceType[] = ['rx', 'caso_clinico', 'documento']
/** Restricciones del backend (EvidenciaClinicaController): jpg, jpeg, png, webp o pdf de hasta 20 480 KB. */
const acceptedFiles = '.jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf'
const acceptedMime = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
const maxFileSize = 20 * 1024 * 1024
/** Las miniaturas se descargan solo para imágenes pequeñas y visibles (por el endpoint protegido, en memoria). */
const PREVIEW_LIMIT = 5 * 1024 * 1024
const generatedFileName = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]+$/i

function evidenceTitle(record: Evidence): string {
  if (!generatedFileName.test(record.nombre_archivo)) return record.nombre_archivo
  return record.descripcion?.trim() || `${evidenceTypes[record.tipo].label} · ${formatDate(record.fecha)}`
}

const formatLabel = (mime: string) => (mime.split('/')[1] ?? mime).replace('jpeg', 'jpg').toUpperCase()

function fileProblem(file: File): string | null {
  if (!/\.(jpe?g|png|webp|pdf)$/i.test(file.name) || (file.type && !acceptedMime.includes(file.type.toLowerCase()))) return 'Selecciona un archivo JPG, PNG, WebP o PDF.'
  if (file.size > maxFileSize) return 'El archivo no puede superar 20 MB.'
  return null
}

function errorMessage(error: unknown): string {
  if (isAxiosError(error)) {
    if (!error.response) return 'No fue posible confirmar el cambio. Consulta las evidencias antes de intentarlo de nuevo.'
    if ([403, 404, 409, 422].includes(error.response.status)) {
      const message = (error.response.data as { message?: unknown } | undefined)?.message
      if (typeof message === 'string' && message.trim() && message.length <= 300 && !/exception|stack|token|password|sqlstate/i.test(message)) return message
    }
  }
  return 'No fue posible completar la operación. Inténtalo de nuevo.'
}

function loadErrorMessage(error: unknown): string {
  return isAxiosError(error) && !error.response ? 'No fue posible comunicarse con el servidor.' : 'No fue posible cargar las evidencias clínicas.'
}

function UploadProgress({ upload }: { upload: Upload }) {
  const percent = upload.phase === 'sending' && upload.fraction !== null ? Math.round(upload.fraction * 100) : null
  const label = upload.phase === 'processing' ? 'Archivo enviado. Procesando en el servidor…' : percent === null ? 'Enviando archivo…' : `Enviando archivo… ${percent} %`
  return <div className="clinical-upload-progress">
    <div aria-label="Progreso de la subida" aria-valuemax={100} aria-valuemin={0} aria-valuenow={percent ?? undefined} aria-valuetext={label} className={`clinical-progress${percent === null ? ' is-indeterminate' : ''}`} role="progressbar"><span style={{ width: `${upload.phase === 'processing' ? 100 : percent ?? 40}%` }}/></div>
    <p className="clinical-upload-label">{label}</p>
  </div>
}

function EvidenceForm({ record, busy, upload, error, onSave, onCancel, onDirtyChange }: { record?: Evidence; busy: boolean; upload: Upload | null; error: string | null; onSave: (values: FormValues) => void; onCancel: () => void; onDirtyChange: (dirty: boolean) => void }) {
  const [tipo, setTipo] = useState<EvidenceType>(record?.tipo ?? 'rx')
  const [fecha, setFecha] = useState(record?.fecha.slice(0, 10) ?? '')
  const [descripcion, setDescripcion] = useState(record?.descripcion ?? '')
  const [archivo, setArchivo] = useState<File | null>(null)
  const [validation, setValidation] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const dirty = tipo !== (record?.tipo ?? 'rx') || fecha !== (record?.fecha.slice(0, 10) ?? '') || descripcion !== (record?.descripcion ?? '') || archivo !== null
  useClinicalUnsavedChanges(dirty || busy)
  useEffect(() => { onDirtyChange(dirty); return () => onDirtyChange(false) }, [dirty, onDirtyChange])
  const choose = (file: File | null) => { setArchivo(file); setValidation(file ? fileProblem(file) : null) }
  const onDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault(); setDragging(false)
    if (busy) return
    const file = event.dataTransfer.files[0]
    if (file) choose(file)
  }
  const clearFile = () => { choose(null); if (input.current) input.current.value = ''; input.current?.focus() }
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    if (record && !fecha) { setValidation('Selecciona la fecha de la evidencia.'); return }
    if (!record && !archivo) { setValidation('Selecciona un archivo.'); return }
    const problem = archivo ? fileProblem(archivo) : null
    if (problem) { setValidation(problem); return }
    if (!record && descripcion.length > 1000) { setValidation('La descripción no puede superar 1000 caracteres.'); return }
    setValidation(null)
    onSave({ tipo, fecha, descripcion: descripcion.trim() || null, archivo })
  }
  const FileIcon = archivo?.name.toLowerCase().endsWith('.pdf') ? FileText : Images
  return <form aria-busy={busy || undefined} aria-label={record ? 'Editar evidencia clínica' : 'Registrar evidencia clínica'} className="clinical-evidence-form" noValidate onSubmit={submit}>
    {!record ? <div className="clinical-dropzone-wrap">
      <label className={`clinical-dropzone${dragging ? ' is-dragging' : ''}${archivo ? ' has-file' : ''}${busy ? ' is-busy' : ''}`} htmlFor="evidence-file" onDragLeave={() => setDragging(false)} onDragOver={(event) => { event.preventDefault(); if (!busy) setDragging(true) }} onDrop={onDrop}>
        <UploadCloud aria-hidden="true" size={26}/>
        <span className="clinical-dropzone-title">{dragging ? 'Suelta el archivo para adjuntarlo' : 'Arrastra el archivo aquí o selecciónalo'}</span>
        <span className="clinical-dropzone-hint" id="evidence-file-hint">JPG, PNG, WebP o PDF · máximo 20 MB.</span>
        <input accept={acceptedFiles} aria-describedby="evidence-file-hint" aria-label="Archivo" className="sr-only" disabled={busy} id="evidence-file" onChange={(event) => choose(event.target.files?.[0] ?? null)} ref={input} required type="file"/>
      </label>
      {archivo ? <div className={`clinical-file-chip${validation && validation !== 'Selecciona la fecha de la evidencia.' ? ' is-invalid' : ''}`}><FileIcon aria-hidden="true" size={18}/><span className="clinical-file-name">{archivo.name}</span><span className="clinical-file-size">{formatFileSize(archivo.size)}</span><button aria-label={`Quitar ${archivo.name}`} className="clinical-icon-button clinical-icon-button-sm" disabled={busy} onClick={clearFile} type="button"><X aria-hidden="true" size={16}/></button></div> : null}
    </div> : null}
    <div className="clinical-form-grid">
      <label className="admin-field"><span className="admin-field-label">Tipo</span><select className="admin-input mt-2 w-full text-sm" data-dialog-initial disabled={busy} onChange={(event) => setTipo(event.target.value as EvidenceType)} value={tipo}>{typeOrder.map((id) => <option key={id} value={id}>{evidenceTypes[id].label}</option>)}</select></label>
      <label className="admin-field"><span className="admin-field-label">{record ? 'Fecha' : 'Fecha (opcional)'}</span><input className="admin-input mt-2 w-full text-sm" disabled={busy} onChange={(event) => setFecha(event.target.value)} required={Boolean(record)} type="date" value={fecha}/></label>
      <div className="admin-field sm:col-span-2"><label className="admin-field-label" htmlFor="evidence-description">Descripción (opcional)</label><textarea aria-describedby="evidence-description-count" aria-label="Descripción" className="admin-input clinical-textarea mt-2" disabled={busy} id="evidence-description" maxLength={record ? undefined : 1000} onChange={(event) => setDescripcion(event.target.value)} rows={3} value={descripcion}/>{!record ? <p className="clinical-counter" id="evidence-description-count">{descripcion.length}/1000 caracteres</p> : null}</div>
    </div>
    {upload ? <UploadProgress upload={upload}/> : null}
    {validation || error ? <Notice tone="error">{validation ?? error}</Notice> : null}
    <div className="admin-confirm-actions"><Button disabled={busy} onClick={onCancel} variant="secondary">Volver</Button><Button loading={busy} type="submit">{busy ? 'Guardando…' : record ? 'Guardar cambios' : 'Guardar evidencia'}</Button></div>
  </form>
}

/** Archivo protegido: se descarga con el token por el endpoint autorizado y vive solo como objeto en memoria (se revoca al salir). */
function useEvidenceFile(record: Evidence) {
  const [state, setState] = useState<{ url?: string; error?: string; loading?: boolean }>({})
  const controller = useRef<AbortController | null>(null)
  const objectUrl = useRef<string | null>(null)
  const loading = useRef(false)
  useEffect(() => () => { controller.current?.abort(); if (objectUrl.current) URL.revokeObjectURL(objectUrl.current); objectUrl.current = null }, [record.id])
  const load = useCallback(async () => {
    if (loading.current || objectUrl.current) return
    loading.current = true
    controller.current?.abort()
    const request = new AbortController(); controller.current = request
    setState({ loading: true })
    try {
      const blob = await getEvidenceFile(record.id, request.signal)
      if (request.signal.aborted) return
      const url = URL.createObjectURL(blob); objectUrl.current = url; setState({ url })
    } catch { if (!request.signal.aborted) setState({ error: 'No fue posible abrir el archivo. Inténtalo de nuevo.' }) }
    finally { loading.current = false }
  }, [record.id])
  return { ...state, load }
}

function EvidenceCard({ record, doctor, onEdit, onDelete }: { record: Evidence; doctor: boolean; onEdit: (button: HTMLButtonElement) => void; onDelete: (button: HTMLButtonElement) => void }) {
  const file = useEvidenceFile(record)
  const [preview, setPreview] = useState(false)
  const card = useRef<HTMLLIElement>(null)
  const image = record.mime_type.startsWith('image/')
  const pdf = record.mime_type === 'application/pdf'
  const type = evidenceTypes[record.tipo]
  const TypeIcon = type.icon
  const title = evidenceTitle(record)
  const { load } = file
  useEffect(() => {
    if (!image || record.tamano > PREVIEW_LIMIT || typeof IntersectionObserver === 'undefined' || !card.current) return
    const observer = new IntersectionObserver((entries) => { if (entries.some((entry) => entry.isIntersecting)) { observer.disconnect(); void load() } }, { rootMargin: '120px' })
    observer.observe(card.current)
    return () => observer.disconnect()
  }, [image, record.tamano, load])
  const openPreview = async () => { await load(); setPreview(true) }
  return <li className={`clinical-evidence-card clinical-evidence-${record.tipo}`} ref={card}>
    <div className="clinical-evidence-media">
      {image && file.url ? <button aria-label={`Ampliar vista previa de ${title}`} className="clinical-evidence-thumb" onClick={() => setPreview(true)} type="button"><img alt="" src={file.url}/></button> : <div aria-hidden="true" className="clinical-evidence-placeholder"><TypeIcon size={28}/><span>{formatLabel(record.mime_type)}</span></div>}
      <span className="clinical-evidence-type"><TypeIcon aria-hidden="true" size={13}/>{type.label}</span>
    </div>
    <div className="clinical-evidence-body">
      <p className="clinical-evidence-title">{title}</p>
      {generatedFileName.test(record.nombre_archivo) ? <p className="clinical-evidence-file">Archivo: <span>{record.nombre_archivo}</span></p> : null}
      <dl className="clinical-evidence-meta">
        <div><dt>Fecha</dt><dd>{formatDate(record.fecha)}</dd></div>
        <div><dt>Formato</dt><dd>{formatLabel(record.mime_type)}</dd></div>
        <div><dt>Tamaño</dt><dd>{formatFileSize(record.tamano)}</dd></div>
      </dl>
      {record.descripcion && record.descripcion.trim() !== title ? <p className="clinical-evidence-description">{record.descripcion}</p> : null}
      <div className="clinical-evidence-actions">
        {file.url ? <>
          {image || pdf ? <Button onClick={() => setPreview(true)} size="sm" variant="secondary"><Eye aria-hidden="true" size={15}/>Vista previa</Button> : null}
          <a className="clinical-link" download={record.nombre_archivo} href={file.url}><Download aria-hidden="true" size={14}/>Descargar archivo</a>
          <a className="clinical-link clinical-link-quiet" href={file.url} rel="noopener noreferrer" target="_blank">Ver archivo<ExternalLink aria-hidden="true" size={13}/></a>
        </> : <Button loading={file.loading} onClick={() => { void (image || pdf ? openPreview() : load()) }} size="sm" variant="secondary">{file.loading ? 'Cargando archivo…' : 'Abrir archivo'}</Button>}
        {doctor ? <span className="clinical-evidence-manage">
          <Button onClick={(event) => onEdit(event.currentTarget)} size="sm" variant="ghost"><Pencil aria-hidden="true" size={14}/>Editar evidencia</Button>
          <Button onClick={(event) => onDelete(event.currentTarget)} size="sm" variant="danger-outline"><Trash2 aria-hidden="true" size={14}/>Eliminar evidencia</Button>
        </span> : null}
      </div>
      {file.error ? <Notice tone="error">{file.error}</Notice> : null}
    </div>
    {preview && file.url ? <AccessibleDialog onClose={() => setPreview(false)} title={title} titleId={`evidence-preview-${record.id}`} description={`${type.label} · ${formatDate(record.fecha)} · ${formatFileSize(record.tamano)}`}>
      <div className="clinical-preview">{image ? <img alt={record.descripcion?.trim() || title} src={file.url}/> : <iframe src={file.url} title={`Documento PDF: ${title}`}/>}</div>
      <div className="admin-confirm-actions"><a className="clinical-link" href={file.url} rel="noopener noreferrer" target="_blank">Abrir en otra pestaña</a><a className="admin-btn admin-primary" download={record.nombre_archivo} href={file.url}><Download aria-hidden="true" size={16}/>Descargar</a></div>
    </AccessibleDialog> : null}
  </li>
}

export function PatientEvidenceSection() {
  const patient = useOutletContext<Patient>()
  const { user } = useAuth()
  const doctor = user?.role === 'doctora'
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [busy, setBusy] = useState(false)
  const [upload, setUpload] = useState<Upload | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [filter, setFilter] = useState<EvidenceType | 'all'>('all')
  const pendingMutation = useRef(false)
  const formDirty = useRef(false)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const { confirm, dialog: confirmDialog } = useConfirmDialog()
  const query = useClinicalQuery(['evidence', patient.id], (signal) => getPatientEvidence(patient.id, signal))
  const missing = isAxiosError(query.error) && query.error.response?.status === 404

  const openDialog = (next: Dialog, button: HTMLButtonElement) => { trigger.current = button; setActionError(null); setSuccess(null); setDialog(next) }
  const closeDialog = async () => {
    if (pendingMutation.current) return
    if (formDirty.current && !(await confirm(discardChangesOptions('Hay cambios sin guardar en la evidencia. Si cierras, se perderán.')))) return
    setDialog(null); setActionError(null); trigger.current?.focus()
  }
  const mutate = async (values?: FormValues) => {
    if (!doctor || !dialog || pendingMutation.current) return
    pendingMutation.current = true; setBusy(true); setActionError(null)
    try {
      let message: string
      if (dialog.kind === 'create' && values?.archivo) {
        setUpload({ phase: 'sending', fraction: null })
        message = await createPatientEvidence({ paciente_id: patient.id, tipo: values.tipo, archivo: values.archivo, descripcion: values.descripcion, fecha: values.fecha }, (fraction) => setUpload(fraction >= 1 ? { phase: 'processing' } : { phase: 'sending', fraction }))
      }
      else if (dialog.kind === 'edit' && values) message = await updatePatientEvidence(dialog.record.id, { tipo: values.tipo, descripcion: values.descripcion, fecha: values.fecha })
      else if (dialog.kind === 'delete') message = await deletePatientEvidence(dialog.record.id)
      else return
      await markClinicalQueriesStale(['evidence', patient.id])
      const refreshed = await query.refetch()
      setSuccess(refreshed.isSuccess ? message : `${message} No fue posible actualizar el listado; vuelve a consultarlo.`)
      setDialog(null)
      if (trigger.current && document.contains(trigger.current)) trigger.current.focus()
      else heading.current?.focus()
    } catch (cause) { setActionError(errorMessage(cause)) }
    finally { pendingMutation.current = false; setBusy(false); setUpload(null) }
  }

  const records = [...(query.data ?? [])].sort((a, b) => b.fecha.localeCompare(a.fecha))
  const visible = filter === 'all' ? records : records.filter((record) => record.tipo === filter)
  const counts = typeOrder.map((id) => ({ id, total: records.filter((record) => record.tipo === id).length })).filter(({ total }) => total > 0)

  return <section aria-labelledby="evidence-title" className="admin-surface clinical-panel">
    <div className="clinical-panel-head">
      <div><p className="admin-kicker">Expediente clínico</p><h2 className="clinical-panel-title" id="evidence-title" ref={heading} tabIndex={-1}>Evidencias clínicas</h2>{query.data?.length ? <p className="clinical-panel-text">{query.data.length === 1 ? '1 archivo registrado' : `${query.data.length} archivos registrados`} · radiografías, casos clínicos y documentos.</p> : null}</div>
      {doctor ? <Button onClick={(event) => openDialog({ kind: 'create' }, event.currentTarget)}><Plus aria-hidden="true" size={18}/>Registrar evidencia</Button> : null}
    </div>
    {success ? <Notice className="mt-5 admin-reveal" onDismiss={() => setSuccess(null)} tone="success">{success}</Notice> : null}
    {query.isFetching && query.data && !query.isError ? <p className="clinical-panel-text mt-4" role="status">Actualizando evidencias…</p> : null}
    {query.isError ? missing ? <Notice className="mt-5" tone="error">Paciente no encontrado.</Notice> : <div className="mt-5"><ErrorState description={loadErrorMessage(query.error)} onRetry={() => { void query.refetch() }}/></div>
      : !query.data ? <LoadingState label="Cargando evidencias clínicas…" rows={4}/>
        : query.data.length === 0 ? <div className="mt-5"><EmptyState action={doctor ? <Button onClick={(event) => openDialog({ kind: 'create' }, event.currentTarget)} variant="secondary"><UploadCloud aria-hidden="true" size={16}/>Subir la primera evidencia</Button> : undefined} description="No hay evidencias registradas para este paciente." icon={FileText} title="Sin evidencias clínicas"/></div>
          : <>
            {records.length > 1 && counts.length > 1 ? <div aria-label="Filtrar evidencias por tipo" className="clinical-segments clinical-evidence-filters" role="group">
              <button aria-pressed={filter === 'all'} className="clinical-segment" onClick={() => setFilter('all')} type="button">Todas <span className="clinical-segment-count">{records.length}</span></button>
              {counts.map(({ id, total }) => <button aria-pressed={filter === id} className="clinical-segment" key={id} onClick={() => setFilter(id)} type="button">{evidenceTypes[id].label} <span className="clinical-segment-count">{total}</span></button>)}
            </div> : null}
            <ul aria-label="Evidencias del paciente" className="clinical-evidence-grid">{visible.map((record) => <EvidenceCard doctor={doctor} key={record.id} onDelete={(button) => openDialog({ kind: 'delete', record }, button)} onEdit={(button) => openDialog({ kind: 'edit', record }, button)} record={record}/>)}</ul>
          </>}
    {dialog?.kind === 'delete' ? <ConfirmDialog busy={busy} confirmLabel={busy ? 'Eliminando…' : 'Confirmar eliminación'} cancelLabel="Volver" message={<>¿Eliminar la evidencia <strong className="break-all">{dialog.record.nombre_archivo}</strong>? Esta acción no se puede deshacer.</>} onCancel={() => { void closeDialog() }} onConfirm={() => { void mutate() }} title="Eliminar evidencia clínica">{actionError ? <Notice className="mt-4" tone="error">{actionError}</Notice> : null}</ConfirmDialog> : null}
    {dialog && dialog.kind !== 'delete' ? <AccessibleDialog busy={busy} onClose={() => { void closeDialog() }} title={dialog.kind === 'create' ? 'Registrar evidencia clínica' : 'Editar evidencia clínica'} titleId="evidence-dialog-title"><EvidenceForm busy={busy} error={actionError} key={dialog.kind === 'edit' ? dialog.record.id : 'new'} onCancel={() => { void closeDialog() }} onDirtyChange={(dirty) => { formDirty.current = dirty }} onSave={(values) => { void mutate(values) }} record={dialog.kind === 'edit' ? dialog.record : undefined} upload={upload}/></AccessibleDialog> : null}
    {confirmDialog}
  </section>
}
