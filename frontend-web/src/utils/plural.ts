/** Devuelve "1 paciente encontrado" / "3 pacientes encontrados" según la cantidad. */
export function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`
}
