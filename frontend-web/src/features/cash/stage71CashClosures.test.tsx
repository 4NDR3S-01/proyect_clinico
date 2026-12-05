import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiClient } from '../../services/apiClient'
import { clearClinicalQueries } from '../../services/clinicalQuery'
import { collectPages } from '../../services/pagination'
import { laravelPage } from '../../test/laravelPage'
import * as csv from '../../utils/csvExport'
import { CashClosures } from './CashClosures'
import { getCashClosures } from './cashClosureService'

// Etapa 7.1 · GET /reportes/cierres (backend 3a383c2) y recorrido controlado de páginas.
const day = { id: 'c-1', periodo: 'dia', desde: '2026-12-02', hasta: '2026-12-02', ingresos: '40.00', egresos: '10.00', saldo: '30.00', cantidad_actividades: 2, cerrado_en: '2026-12-03T05:05:00.000000Z', updated_at: '2026-12-03T05:05:00.000000Z' }
const month = { ...day, id: 'c-2', periodo: 'mes', desde: '2026-11-01', hasta: '2026-11-30', ingresos: '900.00', egresos: '1000.00', saldo: '-100.00', cantidad_actividades: 31, cerrado_en: '2026-12-01T05:05:00.000000Z', updated_at: '2026-12-02T20:00:00.000000Z' }
const errorMessage = () => 'No fue posible consultar los cierres.'
afterEach(() => vi.restoreAllMocks())

describe('Etapa 7.1 · cashClosureService', () => {
  it('envía período, página y tamaño y valida importes, fechas y tipos', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: laravelPage([day, month]) })
    const page = await getCashClosures({ periodo: 'mes', page: 2 })
    expect(get).toHaveBeenCalledWith('/reportes/cierres', { params: { periodo: 'mes', page: 2, per_page: 20 } })
    expect(page.data[1]).toMatchObject({ periodo: 'mes', saldo: '-100.00', desde: '2026-11-01' })
    await getCashClosures({ page: 1 })
    expect(get).toHaveBeenLastCalledWith('/reportes/cierres', { params: { page: 1, per_page: 20 } })
  })
  it('rechaza un período desconocido o un importe no numérico', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ data: laravelPage([{ ...day, periodo: 'trimestre' }]) }).mockResolvedValueOnce({ data: laravelPage([{ ...day, saldo: 'abc' }]) })
    await expect(getCashClosures({ page: 1 })).rejects.toThrow()
    await expect(getCashClosures({ page: 1 })).rejects.toThrow()
  })
})

describe('Etapa 7.1 · historial de cierres de caja', () => {
  it('lista los cierres sin sumarlos, marca los recalculados y no ofrece cierre manual', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: laravelPage([day, month]) })
    render(<CashClosures errorMessage={errorMessage}/>)
    const table = await screen.findByRole('table')
    const rows = within(table).getAllByRole('row')
    expect(rows).toHaveLength(3)
    expect(rows[1]).toHaveTextContent('Día')
    expect(rows[2]).toHaveTextContent('Mes')
    expect(rows[2]).toHaveTextContent('recalculado')
    expect(rows[1]).not.toHaveTextContent('recalculado')
    expect(screen.getByText(/sus períodos se superponen, por eso no se muestran totales/)).toBeInTheDocument()
    expect(screen.queryByText(/total/i, { selector: 'tfoot *' })).toBeNull()
    expect(screen.queryByRole('button', { name: /cerrar caja|generar cierre/i })).toBeNull()
  })

  it('filtra por período en el servidor, vuelve a la página 1 y pagina', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: laravelPage([day], { last_page: 3, total: 41 }) })
    render(<CashClosures errorMessage={errorMessage}/>)
    fireEvent.click(await screen.findByRole('button', { name: 'Siguiente' }))
    await waitFor(() => expect(get).toHaveBeenLastCalledWith('/reportes/cierres', expect.objectContaining({ params: { page: 2, per_page: 20 } })))
    fireEvent.click(screen.getByRole('button', { name: 'Mensuales' }))
    await waitFor(() => expect(get).toHaveBeenLastCalledWith('/reportes/cierres', expect.objectContaining({ params: { periodo: 'mes', page: 1, per_page: 20 } })))
    expect(screen.getByRole('button', { name: 'Mensuales' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('exporta solo la página visible y lo indica en el botón y en el nombre del archivo', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: laravelPage([day, month]) })
    const download = vi.spyOn(csv, 'downloadCsv').mockImplementation(() => {})
    render(<CashClosures errorMessage={errorMessage}/>)
    fireEvent.click(await screen.findByRole('button', { name: 'Exportar CSV de esta página' }))
    expect(download).toHaveBeenCalledExactlyOnceWith('cierres-caja-todos-pagina-1.csv', expect.arrayContaining(['Período', 'Saldo (USD)']), [
      ['Día', '2026-12-02', '2026-12-02', 40, 10, 30, 2, day.cerrado_en],
      ['Mes', '2026-11-01', '2026-11-30', 900, 1000, -100, 31, month.cerrado_en],
    ])
  })

  it('distingue el estado vacío del error del servidor', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: laravelPage([]) })
    const { unmount } = render(<CashClosures errorMessage={errorMessage}/>)
    expect(await screen.findByText(/Aún no hay cierres de caja/)).toBeInTheDocument()
    unmount()
    clearClinicalQueries()
    get.mockRejectedValue(new Error('500'))
    render(<CashClosures errorMessage={errorMessage}/>)
    expect(await screen.findByText('No fue posible consultar los cierres.')).toBeInTheDocument()
    expect(screen.queryByText(/Aún no hay cierres/)).toBeNull()
  })
})

describe('Etapa 7.1 · recorrido controlado de páginas', () => {
  const page = (n: number, last: number, total: number) => laravelPage([n], { current_page: n, last_page: last, total, per_page: 1 })
  it('recorre todas las páginas y declara el resultado completo', async () => {
    const fetchPage = vi.fn(async (n: number) => page(n, 3, 3))
    await expect(collectPages(fetchPage)).resolves.toEqual({ items: [1, 2, 3], total: 3, complete: true })
    expect(fetchPage).toHaveBeenCalledTimes(3)
  })
  it('se detiene en el límite y declara el resultado parcial (nunca completo)', async () => {
    const fetchPage = vi.fn(async (n: number) => page(n, 50, 50))
    await expect(collectPages(fetchPage, { maxPages: 2 })).resolves.toEqual({ items: [1, 2], total: 50, complete: false })
  })
  it('se cancela con la señal sin seguir pidiendo páginas', async () => {
    const controller = new AbortController()
    const fetchPage = vi.fn(async (n: number) => { if (n === 1) controller.abort(); return page(n, 5, 5) })
    await expect(collectPages(fetchPage, { signal: controller.signal })).rejects.toThrow()
    expect(fetchPage).toHaveBeenCalledTimes(1)
  })
})
