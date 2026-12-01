import { AlertTriangle, CheckCircle2, Info, X, XCircle, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export type NoticeTone = 'info' | 'success' | 'warning' | 'error'

const icons: Record<NoticeTone, LucideIcon> = { info: Info, success: CheckCircle2, warning: AlertTriangle, error: XCircle }

type NoticeProps = { tone?: NoticeTone; title?: string; children: ReactNode; onDismiss?: () => void; dismissLabel?: string; className?: string }

/**
 * Aviso en línea (notificación persistente junto a la acción que la origina).
 * Errores y advertencias usan role="alert" (anuncio inmediato); información y éxito, role="status".
 */
export function Notice({ tone = 'info', title, children, onDismiss, dismissLabel = 'Cerrar aviso', className = '' }: NoticeProps) {
  const Icon = icons[tone]
  return (
    <div className={['admin-notice', `admin-notice-${tone}`, className].filter(Boolean).join(' ')} role={tone === 'error' || tone === 'warning' ? 'alert' : 'status'}>
      <Icon aria-hidden="true" className="admin-notice-icon" size={18}/>
      <div className="admin-notice-body">{title ? <strong className="admin-notice-title">{title}</strong> : null}{children}</div>
      {onDismiss ? <button aria-label={dismissLabel} className="admin-notice-dismiss" onClick={onDismiss} type="button"><X aria-hidden="true" size={16}/></button> : null}
    </div>
  )
}
