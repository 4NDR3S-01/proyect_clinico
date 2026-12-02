import '@testing-library/jest-dom/vitest'

import { cleanup, configure } from '@testing-library/react'
import { afterEach, vi } from 'vitest'
import { clearClinicalQueries } from '../services/clinicalQuery'
import { clearClinicalViewState } from '../services/clinicalViewState'

// Etapa 6.5 · margen de espera para máquinas cargadas (otros procesos en el equipo). Solo amplía el plazo de
// findBy/waitFor (1 s → 5 s; con 3 s aún falló una primera prueba en frío bajo carga): una prueba que pasa lo sigue haciendo en cuanto se cumple la condición, y ninguna
// aserción depende de que una espera se agote. En reposo la suite no cambia de duración.
configure({ asyncUtilTimeout: 5000 })

vi.stubGlobal('ResizeObserver', class {
  observe() {}
  unobserve() {}
  disconnect() {}
})

afterEach(() => { cleanup(); clearClinicalQueries(); clearClinicalViewState() })
