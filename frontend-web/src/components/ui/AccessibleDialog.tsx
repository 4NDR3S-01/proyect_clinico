import { X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

type AccessibleDialogProps = {
  title: string
  titleId: string
  onClose: () => void
  children: ReactNode
  /** Bloquea el cierre (Escape, fondo y botón) mientras hay una operación en curso. */
  busy?: boolean
  compact?: boolean
  closeLabel?: string
  /** Texto breve que se anuncia junto al título (aria-describedby). */
  description?: ReactNode
  /** `alertdialog` para confirmaciones que interrumpen una acción. */
  role?: 'dialog' | 'alertdialog'
}

/** Diálogos abiertos, del más antiguo al más reciente: solo el superior atiende Escape y Tab. */
const openDialogs: HTMLElement[] = []

/** Modal accesible: foco inicial, trampa de foco, Escape, bloqueo de scroll y retorno del foco al disparador. */
export function AccessibleDialog({ title, titleId, onClose, children, busy = false, compact = false, closeLabel = 'Cerrar diálogo', description, role = 'dialog' }: AccessibleDialogProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  const busyRef = useRef(busy)
  // Se captura en el primer render, antes de mover el foco al diálogo (estable también en StrictMode).
  const [opener] = useState(() => document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null)
  useEffect(() => { onCloseRef.current = onClose; busyRef.current = busy }, [onClose, busy])

  // Foco inicial en el mismo commit en que aparece el diálogo (también si se monta tras una carga diferida):
  // sin un instante en que el foco siga detrás. La pila, el teclado y la devolución del foco van en useEffect,
  // cuya limpieza se ejecuta cuando el panel ya salió del documento.
  useLayoutEffect(() => {
    const first = panelRef.current?.querySelector<HTMLElement>('[data-dialog-initial]') ?? panelRef.current?.querySelector<HTMLElement>('button')
    first?.focus()
  }, [])

  useEffect(() => {
    const panel = panelRef.current
    if (panel) openDialogs.push(panel)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (event: KeyboardEvent) => {
      if (panel && openDialogs[openDialogs.length - 1] !== panel) return
      if (event.key === 'Escape' && !busyRef.current) { event.preventDefault(); onCloseRef.current() }
      if (event.key !== 'Tab' || !panelRef.current) return
      const controls = [...panelRef.current.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')]
        .filter((control) => control.tabIndex >= 0 && control.getClientRects().length > 0)
      const firstControl = controls[0]
      const lastControl = controls[controls.length - 1]
      if (!firstControl || !lastControl) return
      // Si el foco quedó fuera del panel (p. ej., tras pulsar el fondo), Tab lo devuelve al diálogo en lugar de salir a la página.
      if (!panelRef.current.contains(document.activeElement)) { event.preventDefault(); (event.shiftKey ? lastControl : firstControl).focus() }
      else if (event.shiftKey && document.activeElement === firstControl) { event.preventDefault(); lastControl.focus() }
      else if (!event.shiftKey && document.activeElement === lastControl) { event.preventDefault(); firstControl.focus() }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
      const index = panel ? openDialogs.lastIndexOf(panel) : -1
      if (index >= 0) openDialogs.splice(index, 1)
      // WCAG 2.4.3: al cerrar, el foco vuelve al control que abrió el diálogo si sigue en el documento.
      if (opener?.isConnected && !panel?.isConnected) opener.focus({ preventScroll: true })
    }
  }, [opener])

  return createPortal(
    <div className={`admin-shell admin-dialog-layer fixed inset-0 z-50 flex justify-center ${compact ? 'items-center p-4' : 'items-end p-0 sm:items-center sm:p-5'}`}>
      <button aria-label={`Cerrar ${title}`} className="admin-dialog-backdrop absolute inset-0" disabled={busy} onClick={onClose} tabIndex={-1} type="button"/>
      <div aria-describedby={description ? `${titleId}-description` : undefined} aria-labelledby={titleId} aria-modal="true" className={`admin-dialog-panel admin-surface-raised relative flex w-full flex-col overflow-hidden ${compact ? 'max-h-[calc(100dvh-2rem)] max-w-[420px] rounded-[22px]' : 'max-h-[100dvh] max-w-[670px] rounded-t-[22px] sm:max-h-[min(90dvh,850px)] sm:rounded-[22px]'}`} ref={panelRef} role={role}>
        <div className="admin-dialog-header flex shrink-0 items-center justify-between gap-4 px-6 py-5 sm:px-8"><div className="min-w-0"><h2 className="text-xl font-bold tracking-tight text-ink-950" id={titleId}>{title}</h2>{description ? <p className="admin-muted mt-1 text-sm" id={`${titleId}-description`}>{description}</p> : null}</div><button aria-label={closeLabel} className="admin-dialog-close grid size-10 shrink-0 place-items-center focus-visible:outline-2 focus-visible:outline-offset-2" disabled={busy} onClick={onClose} type="button"><X aria-hidden="true" size={20}/></button></div>
        <div className="min-h-0 overflow-y-auto p-6 sm:p-8">{children}</div>
      </div>
    </div>,
    document.body,
  )
}
