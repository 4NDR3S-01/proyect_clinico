/** Exportación CSV en el navegador, a partir de datos ya recibidos del backend (no se recalcula nada). */
export type CsvCell = string | number | null | undefined

/**
 * Escapa una celda: comillas dobles y, para evitar la inyección de fórmulas al abrir el archivo
 * en una hoja de cálculo, antepone un apóstrofo a los textos que empiezan por = + - @ tabulador o retorno.
 * Los números se exportan tal cual (un saldo negativo sigue siendo un número).
 */
export function csvCell(value: CsvCell): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : ''
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return /[",;\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

/** Separador «;» y BOM UTF-8: Excel en configuración regional hispana lo abre con tildes y columnas correctas. */
export function toCsv(header: string[], rows: CsvCell[][]): string {
  return '﻿' + [header, ...rows].map((row) => row.map(csvCell).join(';')).join('\r\n')
}

/** Importe del backend («125.00») como número para la hoja de cálculo; texto vacío si no es numérico. */
export const csvAmount = (value: string | number): CsvCell => { const amount = Number(value); return Number.isFinite(amount) ? amount : '' }

export function downloadCsv(filename: string, header: string[], rows: CsvCell[][]): void {
  const url = URL.createObjectURL(new Blob([toCsv(header, rows)], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.rel = 'noopener'
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}
