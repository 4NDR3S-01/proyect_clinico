import { cloneElement, useId, useState, type FocusEvent, type KeyboardEvent, type ReactElement } from 'react'

type TooltipProps = {
  /** Texto complementario. No sustituye al nombre accesible del control. */
  content: string
  /** Un único elemento enfocable (botón o enlace). */
  children: ReactElement<{ 'aria-describedby'?: string }>
  placement?: 'top' | 'bottom'
}

/** Tooltip accesible: aparece con puntero y teclado, se descarta con Escape y permanece mientras se apunta (WCAG 1.4.13). */
export function Tooltip({ content, children, placement = 'top' }: TooltipProps) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const describedBy = [children.props['aria-describedby'], open ? id : ''].filter(Boolean).join(' ') || undefined
  const onBlur = (event: FocusEvent<HTMLSpanElement>) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false) }
  const onKeyDown = (event: KeyboardEvent<HTMLSpanElement>) => { if (event.key === 'Escape' && open) { event.stopPropagation(); setOpen(false) } }
  return (
    <span className="admin-tooltip-anchor" onBlur={onBlur} onFocus={() => setOpen(true)} onKeyDown={onKeyDown} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      {cloneElement(children, { 'aria-describedby': describedBy })}
      {open ? <span className={`admin-tooltip${placement === 'bottom' ? ' admin-tooltip-bottom' : ''}`} id={id} role="tooltip">{content}</span> : null}
    </span>
  )
}
