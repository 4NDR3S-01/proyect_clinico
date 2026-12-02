import { useEffect } from 'react'
import { useRegisterUnsavedChanges } from '../../services/navigationGuardContext'

/**
 * Protege los cambios sin guardar de un editor clínico.
 * - Navegación interna: la gestiona `UnsavedNavigationGuard` (montado en `App.tsx` para toda la aplicación)
 *   con el `ConfirmDialog` compartido. Desde la Etapa 4.7 ya no existe el respaldo con `window.confirm`,
 *   que solo se alcanzaba al montar el editor fuera de ese proveedor (nunca ocurre en la aplicación).
 * - Recarga o cierre de la pestaña: aviso nativo `beforeunload`, el único que permite el navegador.
 */
export function useClinicalUnsavedChanges(dirty: boolean) {
  useRegisterUnsavedChanges(dirty)
  useEffect(() => {
    if (!dirty) return
    const unload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', unload)
    return () => window.removeEventListener('beforeunload', unload)
  }, [dirty])
}
