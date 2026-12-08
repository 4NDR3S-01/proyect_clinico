import { ClipboardList, RefreshCw, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { EmptyState } from '../components/states/EmptyState'
import { ErrorState } from '../components/states/ErrorState'
import { LoadingState } from '../components/states/LoadingState'
import { AccessibleDialog } from '../components/ui/AccessibleDialog'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { FormField } from '../components/ui/FormField'
import { Notice } from '../components/ui/Notice'
import { Pagination } from '../components/ui/Pagination'
import { SearchField } from '../components/ui/SearchField'
import { Skeleton } from '../components/ui/Skeleton'
import { StatusBadge } from '../components/ui/StatusBadge'
import { Tooltip } from '../components/ui/Tooltip'

// Textos de ejemplo del catálogo interno: no representan pacientes ni datos reales.
const swatches = ['--ds-brand-50', '--ds-brand-100', '--ds-brand-200', '--ds-brand-500', '--ds-brand-600', '--ds-brand-700', '--ds-ink-950', '--ds-slate-100', '--ds-slate-200', '--ds-slate-500', '--ds-slate-600', '--ds-danger-600', '--ds-success-700', '--ds-warning-700', '--ds-info-700']
const radii = ['--ds-radius-sm', '--ds-radius-md', '--ds-radius-lg', '--ds-radius-panel', '--ds-radius-pill']
const shadows = ['--ds-shadow-xs', '--ds-shadow-sm', '--ds-shadow-surface', '--ds-shadow-raised']
const spaces = ['--ds-space-1', '--ds-space-2', '--ds-space-3', '--ds-space-4', '--ds-space-6', '--ds-space-8', '--ds-space-12']

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return <Card className="min-w-0 scroll-mt-6" title={title} titleId={id}>{children}</Card>
}

export function DesignSystemPage() {
  const [dialog, setDialog] = useState(false)
  const [page, setPage] = useState(2)
  const [search, setSearch] = useState('')
  const [notice, setNotice] = useState(true)
  return (
    <div className="admin-shell">
      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:px-6">
        <header>
          <p className="admin-kicker">Uso interno · Etapa 2</p>
          <h1 className="admin-page-title mt-2">Sistema de diseño clínico</h1>
          <p className="admin-body mt-2 max-w-2xl">Tokens y componentes compartidos del frontend web. Documentación completa en <code>docs/sistema-diseno/README.md</code>.</p>
        </header>

        <Section id="ds-colors" title="Color">
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {swatches.map((name) => <li className="text-xs" key={name}><span className="block h-12 rounded-[10px] border border-black/5" style={{ background: `var(${name})` }}/><code className="admin-meta mt-1 block">{name}</code></li>)}
          </ul>
        </Section>

        <Section id="ds-type" title="Tipografía, espaciado, radios y sombras">
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="grid gap-2">
              <p className="admin-kicker">Kicker · 11 px</p>
              <p className="admin-page-title">Título de página</p>
              <p className="admin-card-title">Título de tarjeta · 18 px</p>
              <p className="admin-body">Texto de cuerpo · 16 px con interlineado 1,65 para lectura cómoda.</p>
              <p className="admin-muted text-sm">Texto secundario · 14 px</p>
              <p className="admin-meta text-xs">Metadato · 12 px</p>
            </div>
            <div className="grid gap-4">
              <div className="flex flex-wrap items-end gap-3">{spaces.map((name) => <span className="grid justify-items-center gap-1 text-[11px]" key={name}><span className="block bg-[color:var(--ds-brand-200)]" style={{ width: `var(${name})`, height: `var(${name})` }}/><code className="admin-meta">{name.replace('--ds-space-', '')}</code></span>)}</div>
              <div className="flex flex-wrap gap-3">{radii.map((name) => <span className="grid size-16 place-items-center border border-[color:var(--ds-border-strong)] bg-[color:var(--ds-surface-tint)] text-[10px]" key={name} style={{ borderRadius: `var(${name})` }}>{name.replace('--ds-radius-', '')}</span>)}</div>
              <div className="flex flex-wrap gap-4">{shadows.map((name) => <span className="grid h-14 w-24 place-items-center rounded-[14px] bg-white text-[10px]" key={name} style={{ boxShadow: `var(${name})` }}>{name.replace('--ds-shadow-', '')}</span>)}</div>
            </div>
          </div>
        </Section>

        <Section id="ds-buttons" title="Botones">
          <div className="flex flex-wrap items-center gap-3">
            <Button>Guardar cambios</Button>
            <Button variant="secondary">Cancelar</Button>
            <Button variant="ghost">Más opciones</Button>
            <Button variant="danger"><Trash2 aria-hidden="true" size={16}/>Eliminar</Button>
            <Button variant="danger-outline">Desactivar</Button>
            <Button disabled>Deshabilitado</Button>
            <Button disabled variant="secondary">Deshabilitado</Button>
            <Button loading>Guardando…</Button>
            <Button size="sm" variant="secondary">Pequeño</Button>
          </div>
        </Section>

        <Section id="ds-fields" title="Campos, selectores, buscador y filtros">
          <div className="grid gap-5 md:grid-cols-2">
            <FormField hint="Diez dígitos, sin guiones." id="ds-cedula" label="Cédula" placeholder="0000000000" required/>
            <FormField error="Ese valor ya está registrado." id="ds-error" label="Campo con error" defaultValue="Ejemplo"/>
            <label className="admin-field-label" htmlFor="ds-select">Estado<select className="admin-input mt-2 w-full text-[15px]" id="ds-select"><option>Todos los estados</option><option>Pendiente</option></select></label>
            <FormField disabled id="ds-disabled" label="Campo deshabilitado" value="Solo lectura" readOnly/>
          </div>
          <div className="admin-filter-bar mt-6">
            <SearchField id="ds-search" label="Buscar registros" onChange={(event) => setSearch(event.target.value)} placeholder="Nombre o código" value={search}/>
            <label className="admin-field-label" htmlFor="ds-month">Mes<input className="admin-input mt-1 w-full text-sm" id="ds-month" type="month"/></label>
            <div className="admin-filter-actions"><Button variant="secondary">Limpiar</Button><Button>Aplicar</Button></div>
          </div>
        </Section>

        <Section id="ds-table" title="Tabla y paginación">
          <div className="admin-table-wrap">
            <table className="admin-table min-w-[520px]">
              <thead><tr><th scope="col">Registro</th><th scope="col">Estado</th><th className="admin-table-num" scope="col">Importe</th></tr></thead>
              <tbody>
                <tr><td>Ejemplo A</td><td><StatusBadge tone="ready">Programada</StatusBadge></td><td className="admin-table-num">$25,00</td></tr>
                <tr><td>Ejemplo B</td><td><StatusBadge tone="completed">Completada</StatusBadge></td><td className="admin-table-num">$40,00</td></tr>
                <tr><td>Ejemplo C</td><td><StatusBadge tone="cancelled">Cancelada</StatusBadge></td><td className="admin-table-num">$0,00</td></tr>
              </tbody>
            </table>
          </div>
          <Pagination className="mt-4" hasNext={page < 3} hasPrevious={page > 1} label="Páginas de ejemplo" lastPage={3} onNext={() => setPage(page + 1)} onPrevious={() => setPage(page - 1)} page={page}/>
        </Section>

        <Section id="ds-status" title="Etiquetas de estado, avisos y tooltips">
          <div className="flex flex-wrap gap-2">
            <StatusBadge tone="pending">Pendiente</StatusBadge><StatusBadge tone="ready">Programada</StatusBadge><StatusBadge tone="completed">Completada</StatusBadge><StatusBadge tone="cancelled">Cancelada</StatusBadge><StatusBadge dot tone="warning">Por revisar</StatusBadge>
          </div>
          <div className="mt-5 grid gap-3">
            <Notice tone="info">La agenda se actualiza al cambiar de mes.</Notice>
            {notice ? <Notice onDismiss={() => setNotice(false)} tone="success">Registro actualizado correctamente.</Notice> : null}
            <Notice tone="warning" title="Cambios sin guardar">Guarda antes de salir del odontograma.</Notice>
            <Notice tone="error">No fue posible comunicarse con el servidor.</Notice>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <Tooltip content="Vuelve a consultar el servidor"><button aria-label="Recargar" className="admin-secondary grid size-11 place-items-center rounded-[10px]" type="button"><RefreshCw aria-hidden="true" size={18}/></button></Tooltip>
            <Tooltip content="Disponible solo para la doctora" placement="bottom"><Button variant="secondary">Con tooltip inferior</Button></Tooltip>
          </div>
        </Section>

        <div className="grid min-w-0 gap-6 lg:grid-cols-2">
          <EmptyState action={<Button variant="secondary">Crear registro</Button>} description="Cuando existan registros aparecerán en esta lista." icon={ClipboardList} title="Sin registros"/>
          <ErrorState onRetry={() => undefined}/>
        </div>

        <Section id="ds-loading" title="Carga, skeleton y modal">
          <div className="grid gap-6 md:grid-cols-2">
            <div><LoadingState/><LoadingState label="Cargando lista…" rows={3}/></div>
            <div className="grid gap-3"><Skeleton height="2.5rem" width="60%"/><Skeleton/><Skeleton width="80%"/><Button className="mt-2 w-fit" onClick={() => setDialog(true)} variant="secondary">Abrir modal</Button></div>
          </div>
        </Section>
      </main>
      {dialog ? <AccessibleDialog compact description="Esta acción no se puede deshacer." onClose={() => setDialog(false)} title="Confirmar eliminación" titleId="ds-dialog-title"><div className="flex flex-wrap justify-end gap-3"><Button onClick={() => setDialog(false)} variant="secondary">Cancelar</Button><Button onClick={() => setDialog(false)} variant="danger">Eliminar</Button></div></AccessibleDialog> : null}
    </div>
  )
}
