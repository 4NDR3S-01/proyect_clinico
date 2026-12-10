import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useBlocker } from 'react-router-dom'
import { discardChangesOptions, useConfirmDialog } from '../components/ui/useConfirmDialog'
import { NavigationGuardContext, UnsavedEditorsContext, type RegisterUnsavedEditor } from './navigationGuardContext'

/** A single blocker covers history Back/Forward and programmatic navigation. */
export function UnsavedNavigationGuard({ children }: { children: ReactNode }) {
  const [editors, setEditors] = useState<Set<symbol>>(() => new Set())
  const register = useCallback<RegisterUnsavedEditor>((id, dirty) => {
    setEditors((current) => {
      if (current.has(id) === dirty) return current
      const next = new Set(current)
      if (dirty) next.add(id)
      else next.delete(id)
      return next
    })
  }, [])
  const blocker = useBlocker(editors.size > 0)
  const latest = useRef(blocker)
  const { confirm, dialog } = useConfirmDialog()
  useEffect(() => { latest.current = blocker })
  const blocked = blocker.state === 'blocked'
  useEffect(() => {
    if (!blocked) return
    void confirm(discardChangesOptions('Hay cambios sin guardar. Si sales de esta pantalla, se perderán.', 'Descartar y salir')).then((confirmed) => {
      const current = latest.current
      if (current.state !== 'blocked') return
      if (confirmed) current.proceed()
      else current.reset()
    })
  }, [blocked, confirm])
  return <NavigationGuardContext.Provider value={register}><UnsavedEditorsContext.Provider value={editors.size > 0}>{children}{dialog}</UnsavedEditorsContext.Provider></NavigationGuardContext.Provider>
}
