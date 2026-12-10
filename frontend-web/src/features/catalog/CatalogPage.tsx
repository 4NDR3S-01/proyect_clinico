import { isAxiosError } from 'axios'
import { Clock3, Layers3, Pencil, Plus, SearchX, Tag } from 'lucide-react'
import { memo, useCallback, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { EmptyState } from '../../components/states/EmptyState'
import { ErrorState } from '../../components/states/ErrorState'
import { LoadingState } from '../../components/states/LoadingState'
import { AccessibleDialog } from '../../components/ui/AccessibleDialog'
import { IncrementalList } from '../../components/ui/IncrementalList'
import { Notice } from '../../components/ui/Notice'
import { SearchField } from '../../components/ui/SearchField'
import { discardChangesOptions, useConfirmDialog } from '../../components/ui/useConfirmDialog'
import { formatCurrency } from '../../utils/displayFormat'
import { markClinicalQueriesStale, useClinicalQuery } from '../../services/clinicalQuery'
import { useClinicalViewState } from '../../services/clinicalViewState'
import { createCategory, createService, deleteService, getCategories, getServices, setCategoryActive, setServiceActive, updateCategory, updateService, type ConsultingService, type ServiceValues } from './catalogService'
import './catalog.css'

type ServiceForm = { categoria_id: string; nombre: string; descripcion: string; imagen: string; precio: string; duracion_minutos: string }
type StatusFilter = 'todos' | 'activos' | 'inactivos'
const emptyForm: ServiceForm = { categoria_id: '', nombre: '', descripcion: '', imagen: '', precio: '', duracion_minutos: '' }
const statusFilters: { value: StatusFilter; label: string }[] = [{ value: 'todos', label: 'Todos' }, { value: 'activos', label: 'Activos' }, { value: 'inactivos', label: 'Inactivos' }]
const normalize = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

function errorMessage(error: unknown): string {
  if (isAxiosError(error)) {
    if (!error.response) return 'No fue posible comunicarse con el servidor.'
    if ([403, 404, 409, 422].includes(error.response.status)) {
      const data = error.response.data as { message?: unknown; errors?: Record<string, unknown> } | undefined
      const fieldError = data?.errors && Object.values(data.errors).flat().find((value): value is string => typeof value === 'string' && Boolean(value.trim()))
      if (error.response.status === 422 && fieldError) return fieldError
      if (typeof data?.message === 'string' && data.message.trim()) return data.message
    }
  }
  return 'No fue posible completar la operación.'
}

/** Validación local alineada con el backend (required, max:255/500, numeric min:0, integer min:1). */
function validateService(form: ServiceForm): Partial<Record<keyof ServiceForm, string>> {
  const errors: Partial<Record<keyof ServiceForm, string>> = {}
  if (!form.categoria_id) errors.categoria_id = 'Selecciona una categoría.'
  if (!form.nombre.trim()) errors.nombre = 'El nombre es obligatorio.'
  if (!form.descripcion.trim()) errors.descripcion = 'La descripción es obligatoria.'
  if (form.precio.trim() && (!/^\d+(?:\.\d{1,2})?$/.test(form.precio.trim()) || Number(form.precio) > 99999999.99)) errors.precio = 'Ingresa un precio en USD mayor o igual a 0, con máximo dos decimales.'
  if (form.duracion_minutos.trim() && (!/^\d+$/.test(form.duracion_minutos.trim()) || Number(form.duracion_minutos) < 1)) errors.duracion_minutos = 'La duración debe ser un número entero de minutos mayor que 0.'
  return errors
}

type CardActions = { onEdit: (service: ConsultingService, trigger: HTMLElement) => void; onToggle: (service: ConsultingService) => void; onDelete: (service: ConsultingService) => void }
/** Tarjeta memoizada: «Mostrar más» y los cambios de filtro no vuelven a renderizar las tarjetas ya mostradas. */
const ServiceCard = memo(function ServiceCard({ service, busy, onEdit, onToggle, onDelete }: CardActions & { service: ConsultingService; busy: boolean }) {
  return <li className={`catalog-card${service.activo ? '' : ' is-inactive'}`}>
              <div className="catalog-card-head"><h3 className="catalog-card-title">{service.nombre}</h3><span className={`admin-pill ${service.activo ? 'admin-pill-ready' : 'admin-pill-pending'}`}>{service.activo ? 'Activo' : 'Inactivo'}</span></div>
              <p className="catalog-card-category"><Tag aria-hidden="true" size={14}/>{service.categoria?.nombre ?? 'Categoría no disponible'}</p>
              <p className="catalog-card-description">{service.descripcion}</p>
              <dl className="catalog-card-facts"><div><dt>Precio</dt><dd>{service.precio === null ? <span className="catalog-muted">Sin precio</span> : formatCurrency(service.precio)}</dd></div><div><dt>Duración</dt><dd>{service.duracion_minutos === null ? <span className="catalog-muted">Sin duración</span> : <><Clock3 aria-hidden="true" size={14}/>{service.duracion_minutos} min</>}</dd></div></dl>
              <div className="catalog-card-actions">
                <button aria-disabled={busy || undefined} aria-label={`Editar ${service.nombre}`} className="admin-secondary catalog-small-button" onClick={(event) => onEdit(service, event.currentTarget)} type="button">Editar</button>
                <button aria-label={`${service.activo ? 'Desactivar' : 'Activar'} ${service.nombre}`} className="admin-secondary catalog-small-button" disabled={busy} onClick={() => onToggle(service)} type="button">{service.activo ? 'Desactivar' : 'Activar'}</button>
                <button className="admin-danger-outline catalog-small-button catalog-delete" disabled={busy} onClick={() => onDelete(service)} type="button">Eliminar</button>
              </div>
            </li>
})

export function CatalogPage() {
  const [categoryName, setCategoryName] = useState('')
  const [editingCategory, setEditingCategory] = useState<string | null>(null)
  const [serviceDialog, setServiceDialog] = useState<{ editing: ConsultingService | null } | null>(null)
  const [serviceForm, setServiceForm] = useState<ServiceForm>(emptyForm)
  const [formErrors, setFormErrors] = useState<Partial<Record<keyof ServiceForm, string>>>({})
  const [dialogError, setDialogError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [search, setSearch] = useClinicalViewState('catalog.search', () => '')
  const [categoryFilter, setCategoryFilter] = useClinicalViewState('catalog.category', () => '')
  const [statusFilter, setStatusFilter] = useClinicalViewState<StatusFilter>('catalog.status', () => 'todos')
  const pending = useRef(false)
  const serviceTrigger = useRef<HTMLElement | null>(null)
  const [initialForm, setInitialForm] = useState<ServiceForm>(emptyForm)
  const { confirm, dialog: confirmDialog } = useConfirmDialog()

  const categoriesQuery = useClinicalQuery(['catalog', 'categories'], getCategories)
  const servicesQuery = useClinicalQuery(['catalog', 'services'], getServices)
  const load = async (scope: 'all' | 'services' = 'all'): Promise<boolean> => {
    await markClinicalQueriesStale(scope === 'all' ? ['catalog'] : ['catalog', 'services'])
    if (scope === 'services') return (await servicesQuery.refetch()).isSuccess
    const [categories, services] = await Promise.all([categoriesQuery.refetch(), servicesQuery.refetch()])
    return categories.isSuccess && services.isSuccess
  }

  /** Ejecuta una operación de escritura una sola vez; devuelve true si el servidor la confirmó. */
  const mutate = async (request: () => Promise<unknown>, message: string, options: { after?: () => void; scope?: 'all' | 'services'; inDialog?: boolean } = {}): Promise<boolean> => {
    if (pending.current) return false
    pending.current = true
    setBusy(true); setError(null); setSuccess(null); setDialogError(null)
    try {
      await request()
      options.after?.()
      if (await load(options.scope ?? 'all')) setSuccess(message)
      else setError('El cambio se confirmó, pero no fue posible actualizar el catálogo.')
      return true
    } catch (cause) {
      if (options.inDialog) setDialogError(errorMessage(cause)); else setError(errorMessage(cause))
      if (isAxiosError(cause) && [404, 409].includes(cause.response?.status ?? 0)) await load(options.scope ?? 'all')
      return false
    } finally { pending.current = false; setBusy(false) }
  }

  const submitCategory = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nombre = categoryName.trim()
    if (!nombre) return
    void mutate(
      () => editingCategory ? updateCategory(editingCategory, nombre) : createCategory(nombre),
      editingCategory ? 'Categoría actualizada.' : 'Categoría creada.',
      { after: () => { setCategoryName(''); setEditingCategory(null) } },
    )
  }

  const openService = (editing: ConsultingService | null, trigger: HTMLElement) => {
    if (pending.current) return
    serviceTrigger.current = trigger
    const form = editing ? { categoria_id: editing.categoria_id, nombre: editing.nombre, descripcion: editing.descripcion, imagen: editing.imagen ?? '', precio: editing.precio ?? '', duracion_minutos: editing.duracion_minutos?.toString() ?? '' } : { ...emptyForm, categoria_id: categoryFilter && categoriesQuery.data?.some((category) => category.id === categoryFilter && category.activo) ? categoryFilter : '' }
    setInitialForm(form)
    setServiceForm(form); setFormErrors({}); setDialogError(null); setSuccess(null)
    setServiceDialog({ editing })
  }
  const dirty = JSON.stringify(serviceForm) !== JSON.stringify(initialForm)
  const closeService = async () => {
    if (pending.current) return
    if (dirty && !(await confirm(discardChangesOptions('Hay cambios sin guardar en el servicio. Si cierras, se perderán.')))) return
    setServiceDialog(null)
    serviceTrigger.current?.focus()
  }
  const submitService = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!serviceDialog || pending.current) return
    const errors = validateService(serviceForm)
    setFormErrors(errors)
    const first = Object.keys(errors)[0]
    if (first) { document.getElementById(`service-${first === 'categoria_id' ? 'category' : first === 'duracion_minutos' ? 'duration' : first === 'precio' ? 'price' : first === 'descripcion' ? 'description' : 'name'}`)?.focus(); return }
    const values: ServiceValues = {
      categoria_id: serviceForm.categoria_id,
      nombre: serviceForm.nombre.trim(),
      descripcion: serviceForm.descripcion.trim(),
      imagen: serviceForm.imagen.trim() || null,
      precio: serviceForm.precio.trim() ? Number(serviceForm.precio) : null,
      duracion_minutos: serviceForm.duracion_minutos.trim() ? Number(serviceForm.duracion_minutos) : null,
    }
    const editing = serviceDialog.editing
    void mutate(() => editing ? updateService(editing.id, values) : createService(values), editing ? 'Servicio actualizado.' : 'Servicio creado.', {
      scope: 'services', inDialog: true,
      after: () => { setServiceDialog(null); serviceTrigger.current?.focus() },
    })
  }
  const removeService = async (service: ConsultingService) => {
    if (!(await confirm({ title: 'Eliminar servicio', message: <>¿Eliminar el servicio <strong>{service.nombre}</strong>? Esta acción no se puede deshacer.</>, confirmLabel: 'Confirmar eliminación', tone: 'danger' }))) return
    void mutate(() => deleteService(service.id), 'Servicio eliminado.', { scope: 'services' })
  }
  const latest = useRef({ openService, removeService, mutate })
  useLayoutEffect(() => { latest.current = { openService, removeService, mutate } })
  const onEdit = useCallback((service: ConsultingService, trigger: HTMLElement) => latest.current.openService(service, trigger), [])
  const onDelete = useCallback((service: ConsultingService) => { void latest.current.removeService(service) }, [])
  const onToggle = useCallback((service: ConsultingService) => { void latest.current.mutate(() => setServiceActive(service.id, !service.activo), service.activo ? 'Servicio desactivado.' : 'Servicio activado.', { scope: 'services' }) }, [])
  const updateForm = (field: keyof ServiceForm, value: string) => { setServiceForm((current) => ({ ...current, [field]: value })); setFormErrors((current) => ({ ...current, [field]: undefined })) }

  const categories = categoriesQuery.data ?? []
  const services = servicesQuery.data ?? []
  const activeCategories = categories.filter(({ activo }) => activo)
  const selectedInactiveCategory = serviceDialog?.editing ? categories.find(({ id, activo }) => id === serviceForm.categoria_id && !activo) : undefined
  const term = normalize(search)
  const visible = services.filter((service) => (!categoryFilter || service.categoria_id === categoryFilter) && (statusFilter === 'todos' || service.activo === (statusFilter === 'activos')) && (!term || normalize(`${service.nombre} ${service.descripcion} ${service.categoria?.nombre ?? ''}`).includes(term)))
  const filtered = Boolean(term || categoryFilter || statusFilter !== 'todos')
  const usage = (categoryId: string) => services.filter((service) => service.categoria_id === categoryId).length
  const fieldError = (field: keyof ServiceForm) => formErrors[field] ? <p className="catalog-field-error" id={`service-${field}-error`}>{formErrors[field]}</p> : null
  const described = (field: keyof ServiceForm) => (formErrors[field] ? { 'aria-invalid': true, 'aria-describedby': `service-${field}-error` } : {})

  return <div className="admin-reveal catalog-page max-w-[1390px] space-y-5">
    <header className="catalog-header">
      <div><p className="admin-kicker">Gestión del consultorio</p><h1 className="admin-page-title mt-1">Mis servicios</h1><p className="admin-body mt-1 text-sm sm:text-base">Gestiona las categorías y los servicios que ofreces a tus pacientes.</p></div>
      {servicesQuery.data ? <button aria-disabled={busy || undefined} className="admin-primary catalog-primary" disabled={!activeCategories.length} onClick={(event) => openService(null, event.currentTarget)} type="button"><Plus aria-hidden="true" size={18}/>Nuevo servicio</button> : null}
    </header>
    {servicesQuery.data && categoriesQuery.data && !activeCategories.length ? <Notice tone="info">Crea o activa una categoría para poder registrar servicios.</Notice> : null}
    {error ? <Notice onDismiss={() => setError(null)} tone="error">{error}</Notice> : null}
    {success ? <Notice onDismiss={() => setSuccess(null)} tone="success">{success}</Notice> : null}
    {servicesQuery.data ? <dl className="catalog-summary"><div><dt>Servicios</dt><dd>{services.length}</dd></div><div><dt>Activos</dt><dd>{services.filter((service) => service.activo).length}</dd></div><div><dt>Categorías activas</dt><dd>{categoriesQuery.data ? activeCategories.length : '—'}</dd></div></dl> : null}

    <div className="catalog-layout">
      <div className="catalog-main">
        {servicesQuery.data ? <section aria-labelledby="catalog-services-title" className="admin-surface catalog-panel">
          <div className="catalog-panel-head"><h2 className="catalog-panel-title" id="catalog-services-title">Servicios</h2><span className="catalog-count">{services.length} {services.length === 1 ? 'servicio' : 'servicios'}</span></div>
          {services.length ? <div className="catalog-toolbar">
            <SearchField autoComplete="off" className="catalog-search" id="catalog-search" label="Buscar servicio" maxLength={120} onChange={(event) => setSearch(event.target.value)} placeholder="Nombre, descripción o categoría" value={search}/>
            <div className="catalog-filter"><label className="admin-meta text-xs font-semibold" htmlFor="catalog-category-filter">Categoría</label><select className="admin-input mt-1 w-full text-sm" id="catalog-category-filter" onChange={(event) => setCategoryFilter(event.target.value)} value={categoryFilter}><option value="">Todas</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.nombre}{category.activo ? '' : ' (inactiva)'}</option>)}</select></div>
            <div aria-label="Estado del servicio" className="catalog-segment" role="group">{statusFilters.map((option) => <button aria-pressed={statusFilter === option.value} key={option.value} onClick={() => setStatusFilter(option.value)} type="button">{option.label}</button>)}</div>
          </div> : null}
          {filtered && services.length ? <p className="catalog-view-summary" role="status">Mostrando <strong>{visible.length}</strong> de {services.length} servicios recibidos.</p> : null}
          {!services.length ? <EmptyState description="No se han registrado servicios." icon={Layers3} title="Sin servicios"/>
            : !visible.length ? <div className="catalog-empty"><SearchX aria-hidden="true" size={22}/><p className="catalog-empty-title">Ningún servicio coincide con los filtros</p><button className="admin-secondary catalog-small-button" onClick={() => { setSearch(''); setCategoryFilter(''); setStatusFilter('todos') }} type="button">Limpiar filtros</button></div>
            : <IncrementalList className="catalog-grid" items={visible} renderItem={(service) => <ServiceCard busy={busy} key={service.id} onDelete={onDelete} onEdit={onEdit} onToggle={onToggle} service={service}/>}/>}
        </section> : servicesQuery.isError ? <ErrorState description={errorMessage(servicesQuery.error)} onRetry={() => { void servicesQuery.refetch() }}/> : <LoadingState/>}
      </div>

      <aside className="catalog-side">
        {categoriesQuery.data ? <section aria-labelledby="catalog-categories-title" className="admin-surface catalog-panel">
          <div className="catalog-panel-head"><h2 className="catalog-panel-title" id="catalog-categories-title">Categorías</h2><span className="catalog-count">{categories.length}</span></div>
          <form className="catalog-category-form" onSubmit={submitCategory}>
            <div className="min-w-0 flex-1"><label className="admin-meta text-xs font-semibold" htmlFor="category-name">Nombre de la categoría</label><input className="admin-input mt-1 w-full text-sm" id="category-name" maxLength={255} onChange={(event) => setCategoryName(event.target.value)} placeholder="Ej. Ortodoncia" required type="text" value={categoryName}/></div>
            <button className="admin-primary catalog-small-button catalog-category-submit" disabled={busy} type="submit">{editingCategory ? 'Guardar categoría' : 'Crear categoría'}</button>
            {editingCategory ? <button className="admin-secondary catalog-small-button" onClick={() => { setEditingCategory(null); setCategoryName('') }} type="button">Cancelar</button> : null}
          </form>
          {categories.length ? <IncrementalList className="catalog-category-list" items={categories} renderItem={(category) => <li className="catalog-category" key={category.id}>
            <div className="min-w-0"><p className="catalog-category-name">{category.nombre}</p><p className="catalog-category-meta"><span className={`admin-pill ${category.activo ? 'admin-pill-ready' : 'admin-pill-pending'}`}>{category.activo ? 'Activa' : 'Inactiva'}</span>{servicesQuery.data ? <span>{usage(category.id)} {usage(category.id) === 1 ? 'servicio' : 'servicios'}</span> : null}</p></div>
            <div className="catalog-category-actions">
              <button aria-label={`Editar categoría ${category.nombre}`} className="admin-ghost catalog-icon-button" disabled={busy} onClick={() => { setEditingCategory(category.id); setCategoryName(category.nombre); document.getElementById('category-name')?.focus() }} title="Editar" type="button"><Pencil aria-hidden="true" size={16}/></button>
              <button className="admin-secondary catalog-small-button" disabled={busy} onClick={() => { void mutate(() => setCategoryActive(category.id, !category.activo), category.activo ? 'Categoría desactivada.' : 'Categoría activada.') }} type="button">{category.activo ? 'Desactivar' : 'Activar'}</button>
            </div>
          </li>}/> : <EmptyState description="No se han registrado categorías." icon={Layers3} title="Sin categorías"/>}
        </section> : categoriesQuery.isError ? <ErrorState description={errorMessage(categoriesQuery.error)} onRetry={() => { void categoriesQuery.refetch() }}/> : <LoadingState/>}
      </aside>
    </div>

    {categoriesQuery.data && categoriesQuery.isError ? <p className="text-sm text-red-700" role="alert">No fue posible actualizar las categorías. <button className="dashboard-retry" onClick={() => { void categoriesQuery.refetch() }} type="button">Reintentar</button></p> : null}
    {servicesQuery.data && servicesQuery.isError ? <p className="text-sm text-red-700" role="alert">No fue posible actualizar los servicios. <button className="dashboard-retry" onClick={() => { void servicesQuery.refetch() }} type="button">Reintentar</button></p> : null}

    {serviceDialog ? <AccessibleDialog busy={busy} onClose={() => { void closeService() }} title={serviceDialog.editing ? 'Editar servicio' : 'Nuevo servicio'} titleId="service-dialog-title">
      <form aria-label="Datos del servicio" className="catalog-form" noValidate onSubmit={submitService}>
        <div className="catalog-form-grid">
          <div><label className="catalog-label" htmlFor="service-category">Categoría <span aria-hidden="true">*</span></label><select className="admin-input mt-1 w-full" data-dialog-initial disabled={busy} id="service-category" onChange={(event) => updateForm('categoria_id', event.target.value)} required value={serviceForm.categoria_id} {...described('categoria_id')}><option value="">Selecciona una categoría</option>{selectedInactiveCategory ? <option value={selectedInactiveCategory.id}>{selectedInactiveCategory.nombre} (inactiva)</option> : null}{activeCategories.map((category) => <option key={category.id} value={category.id}>{category.nombre}</option>)}</select>{fieldError('categoria_id')}</div>
          <div><label className="catalog-label" htmlFor="service-name">Nombre <span aria-hidden="true">*</span></label><input className="admin-input mt-1 w-full" id="service-name" maxLength={255} onChange={(event) => updateForm('nombre', event.target.value)} readOnly={busy} required type="text" value={serviceForm.nombre} {...described('nombre')}/>{fieldError('nombre')}</div>
          <div className="catalog-form-wide"><label className="catalog-label" htmlFor="service-description">Descripción <span aria-hidden="true">*</span></label><textarea className="admin-input mt-1 w-full" id="service-description" onChange={(event) => updateForm('descripcion', event.target.value)} readOnly={busy} required rows={3} value={serviceForm.descripcion} {...described('descripcion')}/>{fieldError('descripcion')}</div>
          <div><label className="catalog-label" htmlFor="service-price">Precio (USD, opcional)</label><div className="catalog-money"><span aria-hidden="true">$</span><input className="admin-input w-full" id="service-price" inputMode="decimal" min={0} onChange={(event) => updateForm('precio', event.target.value)} readOnly={busy} step="0.01" type="number" value={serviceForm.precio} {...described('precio')}/></div>{fieldError('precio')}</div>
          <div><label className="catalog-label" htmlFor="service-duration">Duración en minutos (opcional)</label><input className="admin-input mt-1 w-full" id="service-duration" inputMode="numeric" min={1} onChange={(event) => updateForm('duracion_minutos', event.target.value)} readOnly={busy} step={1} type="number" value={serviceForm.duracion_minutos} {...described('duracion_minutos')}/>{fieldError('duracion_minutos')}</div>
          <div className="catalog-form-wide"><label className="catalog-label" htmlFor="service-image">Referencia de imagen (opcional)</label><input className="admin-input mt-1 w-full" id="service-image" maxLength={500} onChange={(event) => updateForm('imagen', event.target.value)} readOnly={busy} type="text" value={serviceForm.imagen}/><p className="catalog-hint">Texto de referencia que guarda el backend (máximo 500 caracteres).</p></div>
        </div>
        {dialogError ? <p className="catalog-dialog-error" role="alert">{dialogError}</p> : null}
        <div className="catalog-form-actions"><button className="admin-secondary catalog-small-button" disabled={busy} onClick={() => { void closeService() }} type="button">Cancelar</button><button className="admin-primary catalog-small-button" disabled={busy} type="submit">{busy ? 'Guardando…' : serviceDialog.editing ? 'Guardar servicio' : 'Crear servicio'}</button></div>
      </form>
    </AccessibleDialog> : null}
    {confirmDialog}
  </div>
}
