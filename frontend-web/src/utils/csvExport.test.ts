import { afterEach, describe, expect, it, vi } from 'vitest'
import { csvAmount, csvCell, downloadCsv, toCsv } from './csvExport'

afterEach(() => vi.restoreAllMocks())

describe('Etapa 4.5 · exportación CSV', () => {
  it('escapa separadores y comillas y neutraliza fórmulas sin alterar los números', () => {
    expect(csvCell('Limpieza; "premium"')).toBe('"Limpieza; ""premium"""')
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`)
    expect(csvCell('+1')).toBe("'+1")
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)")
    expect(csvCell(-25.5)).toBe('-25.5')
    expect(csvCell(null)).toBe('')
    expect(csvAmount('125.00')).toBe(125)
    expect(csvAmount('n/d')).toBe('')
  })

  it('genera UTF-8 con BOM, separador «;» y una fila por registro', () => {
    const csv = toCsv(['Mes', 'Ingresos'], [['enero', 10], ['febrero', 0]])
    expect(csv.startsWith('﻿')).toBe(true)
    expect(csv.slice(1).split('\r\n')).toEqual(['Mes;Ingresos', 'enero;10', 'febrero;0'])
  })

  it('descarga el archivo y libera la URL temporal', async () => {
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:csv')
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    downloadCsv('reporte.csv', ['A'], [['1']])
    expect(create).toHaveBeenCalledTimes(1)
    expect(click).toHaveBeenCalledTimes(1)
    expect(document.querySelector('a[download]')).toBeNull()
    await new Promise((done) => setTimeout(done, 0))
    expect(revoke).toHaveBeenCalledWith('blob:csv')
  })
})
