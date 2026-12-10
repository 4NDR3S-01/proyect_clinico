import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearClinicalQueries } from '../../services/clinicalQuery'
import { clearClinicalViewState } from '../../services/clinicalViewState'
import * as csv from '../../utils/csvExport'
import { CashPage } from './CashPage'
import { createExpense, getCashSummary, type CashMovement, type CashSummary } from './cashService'

import { getCashClosures } from './cashClosureService'
vi.mock('./cashService', () => ({ getCashSummary: vi.fn(), createExpense: vi.fn(), updateExpense: vi.fn(), deleteExpense: vi.fn() }))
// Etapa 7.1 · la página incluye el historial de cierres (GET /reportes/cierres); aquí se simula vacío para no hacer peticiones reales.
vi.mock('./cashClosureService', async (original) => ({ ...(await original<typeof import('./cashClosureService')>()), getCashClosures: vi.fn() }))
const income: CashMovement = { id: 'a1', tipo: 'ingreso', fecha: '2026-11-05', concepto: 'Limpieza dental', ingreso: '25.00', egreso: '0.00', nombres: 'Lucía Ficticia Mora', codigo_paciente: '002' }
const income2: CashMovement = { id: 'a2', tipo: 'ingreso', fecha: '2026-11-06', concepto: 'Valoración ortodóntica', ingreso: '40.00', egreso: '0.00', nombres: 'Tomás Cierre', codigo_paciente: '012' }
const expense: CashMovement = { id: 'e1', tipo: 'egreso', fecha: '2026-11-04', concepto: 'Compra de guantes', ingreso: '0.00', egreso: '15.00', nombres: null, codigo_paciente: null }
const summary: CashSummary = { periodo: 'mes', ingresos: '65.00', egresos: '15.00', saldo: '50.00', movimientos: [income, income2, expense] }
const renderCash = () => render(<MemoryRouter><CashPage/></MemoryRouter>)
beforeEach(() => { clearClinicalQueries(); clearClinicalViewState(); vi.resetAllMocks(); vi.mocked(getCashSummary).mockResolvedValue(summary); vi.mocked(getCashClosures).mockResolvedValue({ data: [], current_page: 1, last_page: 1, per_page: 20, total: 0, next_page_url: null, prev_page_url: null }) })
afterEach(() => vi.restoreAllMocks())

describe('Etapa 4.5 · Caja', () => {
  it('filtra por tipo y busca sin tildes sobre el período completo, sin tocar los totales del servidor', async () => {
    renderCash()
    await screen.findByText('Limpieza dental')
    const resumen = screen.getByRole('region', { name: 'Resumen de Caja' })
    expect(resumen).toHaveTextContent('2 registros')
    expect(resumen).toHaveTextContent('1 registro')
    expect(screen.getByRole('group', { name: 'Distribución del período' })).toHaveTextContent('23,1 % de los ingresos')
    const types = screen.getByRole('group', { name: 'Tipo de movimiento' })
    fireEvent.click(within(types).getByRole('button', { name: /Egresos/ }))
    expect(within(types).getByRole('button', { name: /Egresos/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByText('Limpieza dental')).not.toBeInTheDocument()
    expect(screen.getByText('Compra de guantes')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Mostrando 1 de 3 movimientos del período')
    fireEvent.click(within(types).getByRole('button', { name: /Todos/ }))
    fireEvent.change(screen.getByLabelText('Buscar movimiento'), { target: { value: 'valoracion' } })
    expect(screen.getByText('Valoración ortodóntica')).toBeInTheDocument()
    expect(screen.queryByText('Compra de guantes')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('+$40.00')
    fireEvent.change(screen.getByLabelText('Buscar movimiento'), { target: { value: '012' } })
    expect(screen.getByText('Valoración ortodóntica')).toBeInTheDocument()
    expect(within(resumen).getByText('$50.00')).toBeInTheDocument()
    expect(getCashSummary).toHaveBeenCalledTimes(1)
  })

  it('muestra un estado vacío propio cuando los filtros no coinciden y lo limpia', async () => {
    renderCash()
    await screen.findByText('Limpieza dental')
    fireEvent.change(screen.getByLabelText('Buscar movimiento'), { target: { value: 'zzz' } })
    expect(screen.getByText('Ningún movimiento coincide con los filtros')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
    expect(screen.getByLabelText('Buscar movimiento')).toHaveValue('')
    expect(screen.getByText('Compra de guantes')).toBeInTheDocument()
  })

  it('exporta a CSV exactamente los movimientos visibles, con los egresos en negativo', async () => {
    const download = vi.spyOn(csv, 'downloadCsv').mockImplementation(() => {})
    renderCash()
    await screen.findByText('Limpieza dental')
    fireEvent.click(screen.getByRole('button', { name: 'Exportar CSV' }))
    const now = new Date()
    expect(download).toHaveBeenLastCalledWith(`caja-dia-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}.csv`, ['Fecha', 'Tipo', 'Concepto', 'Paciente', 'Código de paciente', 'Monto (USD)'], [
      ['2026-11-05', 'Ingreso', 'Limpieza dental', 'Lucía Ficticia Mora', '002', 25],
      ['2026-11-06', 'Ingreso', 'Valoración ortodóntica', 'Tomás Cierre', '012', 40],
      ['2026-11-04', 'Egreso', 'Compra de guantes', '', '', -15],
    ])
    fireEvent.click(within(screen.getByRole('group', { name: 'Tipo de movimiento' })).getByRole('button', { name: /Egresos/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Exportar CSV' }))
    expect(download.mock.lastCall?.[0]).toMatch(/-filtrado\.csv$/)
    expect(download.mock.lastCall?.[2]).toHaveLength(1)
  })

  it('confirma el registro con un aviso que se puede cerrar y actualiza los indicadores', async () => {
    vi.mocked(createExpense).mockResolvedValue('Egreso registrado correctamente.')
    vi.mocked(getCashSummary).mockResolvedValueOnce(summary).mockResolvedValue({ ...summary, egresos: '20.00', saldo: '45.00', movimientos: [...summary.movimientos, { ...expense, id: 'e2', concepto: 'Gasas', egreso: '5.00' }] })
    renderCash(); await screen.findByText('Limpieza dental')
    fireEvent.click(screen.getByRole('button', { name: 'Registrar egreso' }))
    const form = screen.getByRole('form', { name: 'Datos del egreso' })
    fireEvent.change(within(form).getByLabelText('Concepto'), { target: { value: 'Gasas' } })
    fireEvent.change(within(form).getByLabelText('Monto (USD)'), { target: { value: '5' } })
    fireEvent.submit(form)
    expect(await screen.findByText('Egreso registrado correctamente.')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Resumen de Caja' })).getByText('$45.00')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Resumen de Caja' })).toHaveTextContent('2 registros')
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }))
    await waitFor(() => expect(screen.queryByText('Egreso registrado correctamente.')).not.toBeInTheDocument())
  })

  it('cash.css solo declara clases .cash-*', () => {
    const source = readFileSync(resolve(__dirname, 'cash.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    // La clase raíz de cada selector debe ser propia (se admiten descendientes hacia clases compartidas).
    const selectors = [...source.matchAll(/(?:^|[{}])\s*([^{}@]+?)\s*\{/g)].flatMap((match) => match[1].split(',')).map((selector) => /\.([a-zA-Z][\w-]*)/.exec(selector.trim())?.[1]).filter((name): name is string => Boolean(name))
    expect(selectors.filter((name) => !name.startsWith('cash-'))).toEqual([])
  })
})
