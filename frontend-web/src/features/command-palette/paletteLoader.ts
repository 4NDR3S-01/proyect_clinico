import type { CommandPalette } from './CommandPalette'

export type PaletteComponent = typeof CommandPalette

// El diálogo (búsqueda, comandos y estilos) va en un fragmento aparte; el disparador y Ctrl + K siguen en el layout.
let loaded: PaletteComponent | null = null

/** Descarga (o reutiliza) el fragmento del diálogo. Comparte la promesa de import(): nunca descarga dos veces. */
export const loadPalette = () => import('./CommandPalette').then((module) => { loaded = module.CommandPalette; return module })

/** Componente ya cargado, para renderizarlo sin suspender (lazy() solo como respaldo). */
export const loadedPalette = (): PaletteComponent | null => loaded
