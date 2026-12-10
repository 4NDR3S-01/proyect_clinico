import type { ReactNode } from 'react'

type CardProps = { title?: string; titleId?: string; description?: ReactNode; actions?: ReactNode; children: ReactNode; as?: 'section' | 'div' | 'article'; className?: string }

/** Tarjeta base: superficie blanca, borde suave, radio de panel y cabecera opcional. */
export function Card({ title, titleId, description, actions, children, as: Tag = 'section', className = '' }: CardProps) {
  return (
    <Tag aria-labelledby={title && titleId ? titleId : undefined} className={['admin-surface admin-card', className].filter(Boolean).join(' ')}>
      {title || actions ? <div className="admin-card-head"><div className="min-w-0">{title ? <h2 className="admin-card-title" id={titleId}>{title}</h2> : null}{description ? <p className="admin-muted mt-1 text-sm">{description}</p> : null}</div>{actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}</div> : null}
      {children}
    </Tag>
  )
}
