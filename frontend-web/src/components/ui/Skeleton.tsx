import type { CSSProperties } from 'react'

/** Bloque de carga decorativo. Acompáñalo siempre de un texto accesible (LoadingState lo hace). */
export function Skeleton({ width = '100%', height = '0.875rem', className = '' }: { width?: CSSProperties['width']; height?: CSSProperties['height']; className?: string }) {
  return <span aria-hidden="true" className={['admin-skeleton', className].filter(Boolean).join(' ')} style={{ width, height }}/>
}

export function SkeletonRows({ rows = 3 }: { rows?: number }) {
  return <span aria-hidden="true" className="admin-skeleton-stack">{Array.from({ length: rows }, (_, index) => <Skeleton key={index} width={index % 3 === 2 ? '62%' : index % 2 ? '84%' : '100%'}/>)}</span>
}
