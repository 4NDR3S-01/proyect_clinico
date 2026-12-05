import type { ToothDraft } from './odontogramService'

export type Condition = ToothDraft['condition']

/**
 * Estados dentales del contrato `frontend_web_v1` (sin cambios) con su presentación.
 * La inicial y el texto acompañan siempre al color.
 */
export const conditions: readonly { id: Condition; label: string; short: string }[] = [
  { id: 'sano', label: 'Sano', short: 'S' },
  { id: 'caries', label: 'Caries', short: 'C' },
  { id: 'restauracion', label: 'Restauración', short: 'R' },
  { id: 'ausente', label: 'Ausente', short: 'A' },
  { id: 'pendiente', label: 'Por evaluar', short: 'E' },
]

export const conditionOf = (id: string | undefined) => conditions.find((condition) => condition.id === id)

const pieces = ['Incisivo central', 'Incisivo lateral', 'Canino', 'Primer premolar', 'Segundo premolar', 'Primer molar', 'Segundo molar', 'Tercer molar']
const quadrants: Record<number, string> = { 1: 'superior derecho', 2: 'superior izquierdo', 3: 'inferior izquierdo', 4: 'inferior derecho' }

/** Nombre anatómico según la numeración FDI de dos dígitos (cuadrante + posición). */
export function toothName(tooth: number): string {
  const quadrant = quadrants[Math.floor(tooth / 10)]
  const piece = pieces[(tooth % 10) - 1]
  return quadrant && piece ? `${piece} ${quadrant}` : `Pieza ${tooth}`
}
