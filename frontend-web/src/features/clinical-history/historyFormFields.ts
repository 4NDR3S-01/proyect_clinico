import type { ClinicalHistoryFields } from './clinicalHistoryService'

/** Campos del formulario de historial que pueden recibir errores 422 del servidor. */
export const historyFormFields = ['sexo', 'lugar_nacimiento', 'antecedentes_enfermedades', 'cirugias', 'medicacion_actual'] as const satisfies readonly (keyof ClinicalHistoryFields)[]
