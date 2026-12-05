/** Paleta categórica validada (dataviz, modo claro): orden fijo, nunca cíclico. */
export const SERIES = { ingresos: '#257de0', egresos: '#f47230' } as const
export const CATEGORY_COLORS = ['#257de0', '#f47230', '#00b894', '#6a4ce2'] as const

export type MonthPoint = { mes: number; label: string; ingresos: number; egresos: number; saldo: number }

/** Marcas de eje «limpias» (0 / 50 / 100…) a partir del máximo recibido. */
export function niceTicks(max: number, count = 4): number[] {
  if (!(max > 0)) return [0]
  const raw = max / count
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * magnitude).find((value) => value >= raw) ?? raw
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, index) => Math.round(index * step * 100) / 100)
}
