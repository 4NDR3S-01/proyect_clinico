import { HeartPulse, Pill, Scissors, type LucideIcon } from 'lucide-react'
import type { ClinicalHistoryFields } from './clinicalHistoryService'

/** Bloques narrativos del historial: el icono y el tono son solo apoyo visual; el título siempre nombra el contenido. */
export const historyBlocks: readonly { name: 'antecedentes_enfermedades' | 'cirugias' | 'medicacion_actual'; label: string; icon: LucideIcon; tone: 'background' | 'surgery' | 'medication' }[] = [
  { name: 'antecedentes_enfermedades', label: 'Antecedentes de enfermedades', icon: HeartPulse, tone: 'background' },
  { name: 'cirugias', label: 'Cirugías', icon: Scissors, tone: 'surgery' },
  { name: 'medicacion_actual', label: 'Medicación actual', icon: Pill, tone: 'medication' },
]

const recordedFields = ['sexo', 'lugar_nacimiento', 'antecedentes_enfermedades', 'cirugias', 'medicacion_actual'] as const

/** Campos con contenido real (no se cuentan los vacíos ni los nulos). */
export function recordedCount(history: ClinicalHistoryFields): number {
  return recordedFields.filter((field) => Boolean(history[field]?.trim())).length
}

export const HISTORY_FIELD_TOTAL = recordedFields.length
