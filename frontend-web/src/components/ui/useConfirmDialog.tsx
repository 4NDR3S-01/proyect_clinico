import { useCallback, useEffect, useRef, useState } from 'react'
import { ConfirmDialog, type ConfirmOptions } from './ConfirmDialog'

type Pending = ConfirmOptions & { resolve: (confirmed: boolean) => void }

/**
 * Confirmación basada en promesas: `if (await confirm({...})) …`. Renderiza `dialog` en el componente.
 * Si se pide una confirmación con otra abierta, la anterior se resuelve como cancelada.
 * Al desmontar, la pendiente también se resuelve como cancelada.
 */
export function useConfirmDialog() {
  const [pending, setPending] = useState<Pending | null>(null)
  const current = useRef<Pending | null>(null)
  const confirm = useCallback((options: ConfirmOptions) => new Promise<boolean>((resolve) => {
    current.current?.resolve(false)
    const next = { ...options, resolve }
    current.current = next
    setPending(next)
  }), [])
  const settle = useCallback((confirmed: boolean) => {
    const active = current.current
    current.current = null
    setPending(null)
    active?.resolve(confirmed)
  }, [])
  useEffect(() => () => { current.current?.resolve(false); current.current = null }, [])
  const dialog = pending ? <ConfirmDialog {...pending} onCancel={() => settle(false)} onConfirm={() => settle(true)}/> : null
  return { confirm, dialog }
}

/** Textos comunes para descartar cambios sin guardar. */
export const discardChangesOptions = (message = 'Hay cambios sin guardar. Si continúas, se perderán.', confirmLabel = 'Descartar cambios'): ConfirmOptions => ({
  title: '¿Descartar los cambios?', message, confirmLabel, cancelLabel: 'Seguir editando', tone: 'danger',
})
