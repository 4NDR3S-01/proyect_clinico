import { Search } from 'lucide-react'
import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { AccessibleDialog } from '../../components/ui/AccessibleDialog'
import type { UserRole } from '../auth/authService'
import type { PaletteModule } from './CommandPalette'
import { loadedPalette, loadPalette, type PaletteComponent } from './paletteLoader'
import './commandPaletteTrigger.css'

// Si el módulo ya está precargado se renderiza directamente: con lazy() React suspende una vez y retrasa la
// revelación del Suspense (~300 ms medidos en la primera apertura). lazy() queda solo como respaldo.
const LazyCommandPalette = lazy(() => loadPalette().then((module) => ({ default: module.CommandPalette })))

/** Si el fragmento no se puede descargar (sin conexión), se informa sin derribar la aplicación ni perder el trabajo. */
class PaletteLoadBoundary extends Component<{ children: ReactNode; onClose: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (!this.state.failed) return this.props.children
    return <AccessibleDialog closeLabel="Cerrar búsqueda" compact onClose={this.props.onClose} title="Buscar en el sistema" titleId="command-palette-error-title">
      <p className="admin-body text-sm" role="alert">No fue posible abrir el buscador. Comprueba la conexión y vuelve a cargar la página.</p>
    </AccessibleDialog>
  }
}

function PaletteDialog({ component: Palette, ...props }: { component: PaletteComponent; role: UserRole | undefined; modules: PaletteModule[]; onClose: () => void }) {
  return <Palette {...props}/>
}

/** Disparador del encabezado y atajo global Ctrl + K (⌘ K en macOS). */
export function CommandPaletteTrigger({ role, modules }: { role: UserRole | undefined; modules: PaletteModule[] }) {
  const [open, setOpen] = useState(false)
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== 'k') return
      event.preventDefault()
      // No se abre encima de otro diálogo (formularios con cambios, confirmaciones): el foco y el contexto se respetan.
      if (document.querySelector('[aria-modal="true"]')) return
      setOpen(true)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])
  // Precarga en reposo: fuera de la carga inicial, pero lista antes de que se use. Un fallo aquí no hace nada.
  useEffect(() => {
    if (typeof window.requestIdleCallback !== 'function') return
    const handle = window.requestIdleCallback(() => { void loadPalette().catch(() => undefined) }, { timeout: 5000 })
    return () => window.cancelIdleCallback(handle)
  }, [])
  const close = () => setOpen(false)
  return <>
    <button aria-haspopup="dialog" aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'} aria-label="Buscar en el sistema" className="command-trigger" onClick={() => setOpen(true)} onFocus={() => { void loadPalette().catch(() => undefined) }} onPointerEnter={() => { void loadPalette().catch(() => undefined) }} type="button">
      <Search aria-hidden="true" size={16}/><span className="command-trigger-text">Buscar pacientes, módulos…</span><kbd aria-hidden="true" className="command-trigger-kbd">{isMac ? '⌘' : 'Ctrl'} K</kbd>
    </button>
    {open ? <PaletteLoadBoundary onClose={close}>{loadedPalette() ? <PaletteDialog component={loadedPalette()!} modules={modules} onClose={close} role={role}/> : <Suspense fallback={null}><LazyCommandPalette modules={modules} onClose={close} role={role}/></Suspense>}</PaletteLoadBoundary> : null}
  </>
}
