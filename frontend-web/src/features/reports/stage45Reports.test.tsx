import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearClinicalQueries } from '../../services/clinicalQuery'
import { clearClinicalViewState } from '../../services/clinicalViewState'
import * as csv from '../../utils/csvExport'
import { niceTicks } from './reportChartUtils'
import { ReportsPage } from './ReportsPage'
import { getClinicalReport, getEconomicReport, getFinancialReport, getIncomeReport } from './reportService'

vi.mock('./reportService', () => ({ getClinicalReport: vi.fn(), getEconomicReport: vi.fn(), getFinancialReport: vi.fn(), getIncomeReport: vi.fn() }))
const zero = { ingresos: '0.00', egresos: '0.00', saldo: '0.00' }
const year = new Date().getFullYear()
const months = (anio: number, november: { ingresos: string; egresos: string; saldo: string }) => ({ anio, meses: Array.from({ length: 12 }, (_, index) => ({ mes: index + 1, ...(index === 10 ? november : zero) })) })
beforeEach(() => {
  clearClinicalQueries(); clearClinicalViewState(); vi.resetAllMocks()
  vi.mocked(getClinicalReport).mockResolvedValue({ total_pacientes: 47, historiales_clinicos: 1, citas: { pendientes: 2, programadas: 12, completadas: 2, canceladas: 2 }, total_actividades: 3, actividades_frecuentes: [{ actividad: 'Profilaxis ficticia', cantidad: 3 }] })
  vi.mocked(getEconomicReport).mockResolvedValue({ ingresos: '80.00', egresos: '10.00', saldo: '70.00' })
  vi.mocked(getFinancialReport).mockImplementation(async (anio) => (anio === year ? months(anio, { ingresos: '80.00', egresos: '10.00', saldo: '70.00' }) : months(anio, { ingresos: '40.00', egresos: '20.00', saldo: '20.00' })))
  vi.mocked(getIncomeReport).mockResolvedValue({ total_ingresos: '80.00', por_actividad: [{ actividad: '=Ajuste', cantidad: 1, total: '35.00' }, { actividad: 'Profilaxis', cantidad: 2, total: '45.00' }] })
})
afterEach(() => vi.restoreAllMocks())

describe('Etapa 4.5 · Reportes', () => {
  it('distingue los paneles globales del análisis anual y suma los 12 meses recibidos', async () => {
    render(<ReportsPage/>)
    const economic = screen.getByRole('region', { name: 'Reporte económico' })
    expect(economic).toHaveTextContent('Histórico global')
    const financial = screen.getByRole('region', { name: 'Reporte financiero anual' })
    expect(financial).toHaveTextContent('Año seleccionado')
    expect(await within(financial).findByText(`Saldo ${year}`)).toBeInTheDocument()
    expect(within(financial).getAllByText('$70.00').length).toBeGreaterThan(0)
    expect(within(financial).getAllByText('Suma de los 12 meses')).toHaveLength(2)
  })

  it('compara con el año anterior solo cuando se pide, con variación firmada', async () => {
    render(<ReportsPage/>)
    const financial = screen.getByRole('region', { name: 'Reporte financiero anual' })
    await within(financial).findByText(`Saldo ${year}`)
    expect(getFinancialReport).toHaveBeenCalledTimes(1)
    const toggle = screen.getByRole('button', { name: `Comparar con ${year - 1}` })
    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(getFinancialReport).toHaveBeenCalledWith(year - 1, expect.any(AbortSignal)))
    expect(await within(financial).findByText(`▲ +$40.00 (+100 %) frente a ${year - 1}`)).toBeInTheDocument()
    expect(within(financial).getByText(`▼ −$10.00 (-50 %) frente a ${year - 1}`)).toHaveClass('report-delta-good')
    expect(within(financial).getByRole('columnheader', { name: `Saldo ${year - 1}` })).toBeInTheDocument()
  })

  it('muestra el detalle del mes al enfocarlo con el teclado (mismo que con el puntero)', async () => {
    render(<ReportsPage/>)
    const month = await screen.findByRole('img', { name: /^Noviembre: ingresos \$80\.00, egresos \$10\.00, saldo \$70\.00$/ })
    fireEvent.focus(month)
    expect(screen.getByRole('presentation')).toHaveTextContent('Noviembre$80.00 Ingresos$10.00 Egresos$70.00 Saldo')
    fireEvent.blur(month)
    expect(screen.queryByRole('presentation')).not.toBeInTheDocument()
  })

  it('representa citas por estado y actividades frecuentes con recuentos visibles', async () => {
    render(<ReportsPage/>)
    const clinical = screen.getByRole('region', { name: 'Reporte clínico' })
    await within(clinical).findByText('Pacientes')
    expect(within(clinical).getByLabelText('Citas médicas por estado')).toHaveTextContent('Programadas1266,7 %')
    expect(within(clinical).getByRole('list', { name: 'Actividades frecuentes' })).toHaveTextContent('Profilaxis ficticia3 veces')
  })

  it('exporta CSV de cada reporte con los valores del servidor', async () => {
    const download = vi.spyOn(csv, 'downloadCsv').mockImplementation(() => {})
    render(<ReportsPage/>)
    fireEvent.click(await screen.findByRole('button', { name: 'Exportar CSV: Reporte de ingresos' }))
    expect(download).toHaveBeenLastCalledWith('reporte-ingresos-global.csv', ['Actividad', 'Cantidad', 'Total (USD)'], [['=Ajuste', 1, 35], ['Profilaxis', 2, 45]])
    fireEvent.click(await screen.findByRole('button', { name: `Exportar CSV: Reporte financiero ${year}` }))
    const [name, header, rows] = download.mock.lastCall ?? []
    expect(name).toBe(`reporte-financiero-${year}.csv`)
    expect(header).toEqual(['Mes', `Ingresos ${year}`, `Egresos ${year}`, `Saldo ${year}`])
    expect(rows).toHaveLength(12)
    expect(rows?.[10]).toEqual(['Noviembre', 80, 10, 70])
  })

  it('imprime cuando el reporte anual está disponible y valida el año', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    render(<ReportsPage/>)
    fireEvent.click(screen.getByRole('button', { name: 'Imprimir' }))
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1))
    expect(getFinancialReport).toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Año'), { target: { value: '12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Consultar' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Ingresa un año entre 1900 y 9999.')
    expect(screen.getByLabelText('Año')).toHaveAttribute('aria-invalid', 'true')
  })

  it('genera marcas de eje limpias y reports.css solo declara clases propias', () => {
    expect(niceTicks(80)).toEqual([0, 20, 40, 60, 80])
    expect(niceTicks(0)).toEqual([0])
    expect(niceTicks(1234)).toEqual([0, 500, 1000, 1500])
    const source = readFileSync(resolve(__dirname, 'reports.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/@media print\s*\{[\s\S]*$/, '')
    // La clase raíz de cada selector debe ser propia (se admiten descendientes hacia clases compartidas).
    const selectors = [...source.matchAll(/(?:^|[{}])\s*([^{}@]+?)\s*\{/g)].flatMap((match) => match[1].split(',')).map((selector) => /\.([a-zA-Z][\w-]*)/.exec(selector.trim())?.[1]).filter((name): name is string => Boolean(name))
    expect(selectors.filter((name) => !/^reports?-/.test(name))).toEqual([])
  })
})

describe('Etapa 4.5 · Reportes (casos límite)', () => {
  it('empareja la comparación por número de mes aunque el servidor devuelva otro orden o falten meses', async () => {
    const download = vi.spyOn(csv, 'downloadCsv').mockImplementation(() => {})
    vi.mocked(getFinancialReport).mockImplementation(async (anio) => anio === year
      ? months(anio, { ingresos: '80.00', egresos: '10.00', saldo: '70.00' })
      // Año anterior: orden inverso y sin enero.
      : { anio, meses: Array.from({ length: 12 }, (_, index) => ({ mes: 12 - index, ...(12 - index === 11 ? { ingresos: '40.00', egresos: '20.00', saldo: '20.00' } : zero) })).filter((month) => month.mes !== 1) } as never)
    render(<ReportsPage/>)
    const financial = screen.getByRole('region', { name: 'Reporte financiero anual' })
    await within(financial).findByText(`Saldo ${year}`)
    fireEvent.click(screen.getByRole('button', { name: `Comparar con ${year - 1}` }))
    await within(financial).findByRole('columnheader', { name: `Saldo ${year - 1}` })
    const rows = within(financial).getAllByRole('row').slice(1)
    expect(rows[0]).toHaveTextContent(/^Enero.*Sin dato$/)
    expect(rows[10]).toHaveTextContent(/^Noviembre\$80\.00\$10\.00\$70\.00\$20\.00$/)
    fireEvent.click(screen.getByRole('button', { name: `Exportar CSV: Reporte financiero ${year}` }))
    const rowsCsv = download.mock.lastCall?.[2] ?? []
    expect(rowsCsv[0]).toEqual(['Enero', 0, 0, 0, '', '', ''])
    expect(rowsCsv[10]).toEqual(['Noviembre', 80, 10, 70, 40, 20, 20])
  })

  it('muestra saldos negativos marcados, un año sin registros sin inventar cifras y el error del año anterior con reintento', async () => {
    vi.mocked(getFinancialReport).mockImplementation(async (anio) => {
      if (anio === year - 1) throw new Error('network')
      return months(anio, { ingresos: '10.00', egresos: '25.00', saldo: '-15.00' })
    })
    render(<ReportsPage/>)
    const financial = screen.getByRole('region', { name: 'Reporte financiero anual' })
    await within(financial).findByText(`Saldo ${year}`)
    expect(within(financial).getAllByText('-$15.00').some((cell) => cell.classList.contains('report-negative'))).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: `Comparar con ${year - 1}` }))
    expect(await within(financial).findByRole('alert')).toHaveTextContent(`No fue posible cargar ${year - 1} para comparar.`)
    expect(within(financial).getByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
    expect(financial).not.toHaveTextContent('NaN')
  })

  it('un año sin movimientos muestra ceros reales del servidor y el aviso del gráfico', async () => {
    vi.mocked(getFinancialReport).mockImplementation(async (anio) => months(anio, zero))
    render(<ReportsPage/>)
    const financial = screen.getByRole('region', { name: 'Reporte financiero anual' })
    expect(await within(financial).findByText('Sin ingresos ni egresos registrados en este año.')).toBeInTheDocument()
    expect(within(financial).getAllByRole('row')).toHaveLength(13)
    expect(financial).not.toHaveTextContent('NaN')
  })
})

describe('Etapa 4.5 · Reportes (cobertura e impresión)', () => {
  it('no presenta como completo un año con meses ausentes o repetidos y no calcula la variación', async () => {
    // 12 entradas (cumple el contrato) pero enero repetido y sin diciembre.
    vi.mocked(getFinancialReport).mockImplementation(async (anio) => (anio === year
      ? { anio, meses: [{ mes: 1, ...zero }, ...Array.from({ length: 11 }, (_, index) => ({ mes: index + 1, ...(index === 10 ? { ingresos: '80.00', egresos: '10.00', saldo: '70.00' } : zero) }))] }
      : months(anio, { ingresos: '40.00', egresos: '20.00', saldo: '20.00' })))
    render(<ReportsPage/>)
    const financial = screen.getByRole('region', { name: 'Reporte financiero anual' })
    expect(await within(financial).findByText('Datos anuales incompletos')).toBeInTheDocument()
    expect(financial).toHaveTextContent('El servidor no devolvió diciembre.')
    expect(within(financial).getByText(`Ingresos ${year} (parcial)`)).toBeInTheDocument()
    expect(within(financial).getAllByText('Suma de 11 de 12 meses recibidos').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: `Comparar con ${year - 1}` }))
    await within(financial).findByRole('columnheader', { name: `Saldo ${year - 1}` })
    expect(financial).not.toHaveTextContent(/frente a \d{4}/)
  })

  it('imprime solo cuando terminaron todas las consultas visibles', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    let finishClinical: (value: Awaited<ReturnType<typeof getClinicalReport>>) => void = () => {}
    vi.mocked(getClinicalReport).mockImplementation(() => new Promise((done) => { finishClinical = done }))
    render(<ReportsPage/>)
    await screen.findByText(`Saldo ${year}`)
    fireEvent.click(screen.getByRole('button', { name: 'Imprimir' }))
    await new Promise((done) => setTimeout(done, 50))
    expect(print).not.toHaveBeenCalled()
    finishClinical({ total_pacientes: 1, historiales_clinicos: 0, citas: { pendientes: 0, programadas: 0, completadas: 0, canceladas: 0 }, total_actividades: 0, actividades_frecuentes: [] })
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('avisa de reportes incompletos antes de imprimir; cancelar no imprime y continuar deja el aviso impreso', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    vi.mocked(getEconomicReport).mockRejectedValue(new Error('network'))
    render(<ReportsPage/>)
    await screen.findByText(`Saldo ${year}`)
    await within(screen.getByRole('region', { name: 'Reporte económico' })).findByRole('button', { name: 'Reintentar' })
    fireEvent.click(screen.getByRole('button', { name: 'Imprimir' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Hay reportes incompletos' })
    expect(dialog).toHaveTextContent('Reporte económico: no se pudo cargar')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(print).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Imprimir' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Imprimir igualmente' }))
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1))
    expect(screen.getByText('Impresión con reportes incompletos').closest('.report-print-warning')).toHaveTextContent('Reporte económico: no se pudo cargar')
  })
})
