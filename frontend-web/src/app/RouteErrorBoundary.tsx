import { AlertTriangle } from 'lucide-react'
import { Component, type ReactNode } from 'react'
import { Button } from '../components/ui/Button'
import { isChunkLoadError } from './chunkLoadError'

type Props = { children: ReactNode; resetKey: string }
type State = { error: unknown; resetKey: string }

/**
 * Límite de error de cada sección dentro del layout: el menú y el resto del sistema siguen disponibles y el error
 * se descarta al navegar a otra ruta. Nunca muestra trazas ni detalles técnicos.
 */
export class RouteErrorBoundary extends Component<Props, State> {
  state: State = { error: null, resetKey: this.props.resetKey }

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error: error ?? new Error('Error desconocido') }
  }

  /** Al cambiar de ruta se descarta el error (sin volver a montar el contenido de la sección). */
  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey === state.resetKey ? null : { error: null, resetKey: props.resetKey }
  }

  render() {
    if (!this.state.error) return this.props.children
    const connection = isChunkLoadError(this.state.error)
    return <section aria-labelledby="route-error-title" className="admin-state admin-surface mx-auto flex max-w-2xl flex-col items-center rounded-[20px] px-6 py-11 text-center" role="alert">
      <span aria-hidden="true" className="mb-5 grid size-14 place-items-center rounded-2xl border border-red-100 bg-red-50 text-red-700"><AlertTriangle size={26}/></span>
      <h1 className="text-xl font-semibold text-ink-950" id="route-error-title">{connection ? 'No fue posible cargar esta sección' : 'No fue posible mostrar esta sección'}</h1>
      <p className="admin-muted mt-2 max-w-md text-sm leading-6">{connection
        ? 'Comprueba la conexión a internet y vuelve a cargar la página. Las demás secciones siguen disponibles desde el menú.'
        : 'Ocurrió un problema inesperado. Vuelve a cargar la página; si persiste, avisa al responsable del sistema.'}</p>
      <Button className="admin-interactive mt-6" onClick={() => window.location.reload()} variant="secondary">Volver a cargar</Button>
    </section>
  }
}
