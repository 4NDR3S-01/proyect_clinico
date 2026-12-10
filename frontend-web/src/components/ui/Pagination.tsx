import type { ReactNode } from 'react'
import { Button } from './Button'

type PaginationProps = {
  /** Nombre accesible del bloque de navegación, p. ej. "Páginas de pacientes". */
  label: string
  page: number
  lastPage: number
  hasPrevious: boolean
  hasNext: boolean
  onPrevious: () => void
  onNext: () => void
  className?: string
  /** Texto complementario opcional, p. ej. el rango de registros mostrado. */
  summary?: ReactNode
}

/** Paginación de resultados del servidor: el módulo conserva el estado y la consulta. */
export function Pagination({ label, page, lastPage, hasPrevious, hasNext, onPrevious, onNext, className = '', summary }: PaginationProps) {
  return (
    <nav aria-label={label} className={`admin-pagination ${className}`}>
      <span className="admin-pagination-status"><span className="admin-muted text-sm">Página {page} de {lastPage}</span>{summary ? <span className="admin-meta text-sm">{summary}</span> : null}</span>
      <div className="admin-pagination-actions">
        <Button disabled={!hasPrevious} onClick={onPrevious} variant="secondary">Anterior</Button>
        <Button disabled={!hasNext} onClick={onNext} variant="secondary">Siguiente</Button>
      </div>
    </nav>
  )
}
