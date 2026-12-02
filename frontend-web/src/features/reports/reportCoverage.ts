import type { FinancialReport } from './reportService'

/** Cobertura del año: los totales solo se presentan como completos si llegan los 12 meses, sin repetir. */
export function yearCoverage(report: FinancialReport): { complete: boolean; missing: number[]; received: number } {
  const seen = new Set(report.meses.map((month) => month.mes))
  const missing = Array.from({ length: 12 }, (_, index) => index + 1).filter((mes) => !seen.has(mes))
  return { complete: missing.length === 0 && seen.size === report.meses.length, missing, received: seen.size }
}
