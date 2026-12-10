import type { ReactNode } from 'react'

export type StatusTone = 'ready' | 'pending' | 'completed' | 'cancelled' | 'warning'

/** Etiqueta de estado. El color nunca es el único portador del significado: el texto siempre lo nombra. */
export function StatusBadge({ tone, children, dot = false, className = '' }: { tone: StatusTone; children: ReactNode; dot?: boolean; className?: string }) {
  return <span className={['admin-pill', `admin-pill-${tone}`, dot ? 'admin-pill-dot' : '', className].filter(Boolean).join(' ')}>{children}</span>
}
