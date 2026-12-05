import { useId, type ReactNode } from 'react'
import { AccessibleDialog } from './AccessibleDialog'
import { Button } from './Button'

export type ConfirmOptions = {
  title: string
  message: ReactNode
  /** Acción que se ejecutará si se confirma (por ejemplo, «Descartar cambios»). */
  confirmLabel: string
  /** Acción segura, que no modifica nada. Recibe el foco inicial. */
  cancelLabel?: string
  tone?: 'danger' | 'primary'
}

type ConfirmDialogProps = ConfirmOptions & { onConfirm: () => void; onCancel: () => void; busy?: boolean; children?: ReactNode }

/**
 * Confirmación accesible (`alertdialog`) que sustituye a `window.confirm`.
 * El foco inicial va a la acción segura. Escape, el fondo y la X equivalen a cancelar,
 * así que cancelar nunca ejecuta la operación.
 */
export function ConfirmDialog({ title, message, confirmLabel, cancelLabel = 'Cancelar', tone = 'danger', onConfirm, onCancel, busy = false, children }: ConfirmDialogProps) {
  const titleId = useId()
  return (
    <AccessibleDialog busy={busy} compact onClose={onCancel} role="alertdialog" title={title} titleId={titleId}>
      <div className="admin-body text-sm">{message}</div>
      {children}
      <div className="admin-confirm-actions">
        <Button data-dialog-initial disabled={busy} onClick={onCancel} variant="secondary">{cancelLabel}</Button>
        <Button loading={busy} onClick={onConfirm} variant={tone === 'danger' ? 'danger' : 'primary'}>{confirmLabel}</Button>
      </div>
    </AccessibleDialog>
  )
}
