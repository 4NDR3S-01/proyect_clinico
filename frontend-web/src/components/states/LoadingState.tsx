import { SkeletonRows } from '../ui/Skeleton'

/**
 * Estado de carga. Por defecto, texto con indicador giratorio. Con `rows`, muestra un skeleton
 * de esa cantidad de líneas y conserva el texto solo para lectores de pantalla.
 */
export function LoadingState({ label = 'Cargando información…', rows }: { label?: string; rows?: number }) {
  if (rows) return <div className="admin-state py-4" role="status"><span className="sr-only">{label}</span><SkeletonRows rows={rows}/></div>
  return <p className="admin-muted admin-loading py-4 text-sm" role="status"><span aria-hidden="true" className="admin-spinner"/>{label}</p>
}
