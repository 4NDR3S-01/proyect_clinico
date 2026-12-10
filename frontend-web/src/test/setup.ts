import '@testing-library/jest-dom/vitest'

import { cleanup, configure } from '@testing-library/react'
import { afterEach, vi } from 'vitest'
import { clearClinicalQueries } from '../services/clinicalQuery'
import { clearClinicalViewState } from '../services/clinicalViewState'

// Etapa 6.5 · margen de espera para máquinas cargadas (otros procesos en el equipo). Solo amplía el plazo de
// findBy/waitFor (1 s → 5 s; con 3 s aún falló una primera prueba en frío bajo carga): una prueba que pasa lo sigue haciendo en cuanto se cumple la condición, y ninguna
// aserción depende de que una espera se agote. En reposo la suite no cambia de duración.
// VITEST_ASYNC_UTIL_TIMEOUT solo lo usa scripts/vitest-carga.cjs para reproducir la medición con el plazo original (1000).
configure({ asyncUtilTimeout: Number(process.env.VITEST_ASYNC_UTIL_TIMEOUT) || 5000 })

// Etapa 7.1 · barrera de red: jsdom ejecuta XMLHttpRequest y fetch reales. Cualquier destino fuera del bucle local se
// rechaza antes de abrir la conexión (y la prueba falla de forma visible) para que ninguna prueba contacte servicios remotos.
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]'])
function assertLocalTarget(target: string | URL) {
  const url = new URL(String(target), 'http://localhost/')
  if (!LOOPBACK.has(url.hostname)) throw new Error(`Barrera de red de Vitest: destino no local bloqueado (${url.protocol}//${url.hostname})`)
}
const originalOpen = XMLHttpRequest.prototype.open
XMLHttpRequest.prototype.open = function (this: XMLHttpRequest, method: string, url: string | URL, ...rest: unknown[]) {
  assertLocalTarget(url)
  return (originalOpen as (...args: unknown[]) => void).call(this, method, url, ...rest)
} as typeof XMLHttpRequest.prototype.open
if (typeof globalThis.fetch === 'function') {
  const originalFetch = globalThis.fetch
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => { assertLocalTarget(input instanceof Request ? input.url : input); return originalFetch(input, init) }) as typeof fetch
}

vi.stubGlobal('ResizeObserver', class {
  observe() {}
  unobserve() {}
  disconnect() {}
})

afterEach(() => { cleanup(); clearClinicalQueries(); clearClinicalViewState() })
