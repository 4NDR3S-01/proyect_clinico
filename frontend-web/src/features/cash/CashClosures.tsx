import { Archive, Download } from 'lucide-react'
import { useEffect } from 'react'
import { ErrorState } from '../../components/states/ErrorState'
import { LoadingState } from '../../components/states/LoadingState'
import { Pagination } from '../../components/ui/Pagination'
import { useClinicalQuery } from '../../services/clinicalQuery'
import { useClinicalViewState } from '../../services/clinicalViewState'
import { csvAmount, downloadCsv } from '../../utils/csvExport'
import { formatCurrency, formatDate, formatDateTime } from '../../utils/displayFormat'
import { CLOSURE_PERIODS, closurePeriodLabel, getCashClosures, type CashClosure, type ClosurePeriod } from './cashClosureService'

const rangeText = (closure: CashClosure) => closure.desde === closure.hasta ? formatDate(closure.desde) : `${formatDate(closure.desde)} – ${formatDate(closure.hasta)}`
const recalculated = (closure: CashClosure) => Boolean(closure.cerrado_en && closure.updated_at && new Date(closure.updated_at).getTime() - new Date(closure.cerrado_en).getTime() > 60_000)

/**
 * Etapa 7.1 · historial de cierres de caja (GET /reportes/cierres). Solo lectura: los cierres los genera el servidor.
 * No se suman importes entre filas: los períodos (día, semana, mes, año) se superponen.
 */
export function CashClosures({ errorMessage }: { errorMessage: (error: unknown) => string }) {
  const [period, setPeriod] = useClinicalViewState<ClosurePeriod | 'todos'>('cash.closures.period', () => 'todos')
  const [page, setPage] = useClinicalViewState('cash.closures.page', () => 1)
  const query = useClinicalQuery(['cash', 'closures', period, page], (signal) => getCashClosures({ ...(period === 'todos' ? {} : { periodo: period }), page }, signal))
  const data = query.data
  useEffect(() => { if (data && page > data.last_page) setPage(data.last_page) }, [data, page, setPage])
  const periodName = CLOSURE_PERIODS.find((option) => option.value === period)!.label.toLocaleLowerCase('es')

  const exportCsv = () => {
    if (!data) return
    downloadCsv(`cierres-caja-${period}-pagina-${data.current_page}.csv`, ['Período', 'Desde', 'Hasta', 'Ingresos (USD)', 'Egresos (USD)', 'Saldo (USD)', 'Actividades', 'Cerrado en'],
      data.data.map((closure) => [closurePeriodLabel[closure.periodo], closure.desde, closure.hasta, csvAmount(closure.ingresos), csvAmount(closure.egresos), csvAmount(closure.saldo), closure.cantidad_actividades, closure.cerrado_en ?? '']))
  }

  return <section aria-labelledby="cash-closures-title" className="admin-surface cash-closures min-w-0 rounded-[20px] p-3 sm:p-4">
    <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
      <div className="flex items-center gap-3"><span aria-hidden="true" className="grid size-10 place-items-center rounded-xl bg-[color:var(--ds-brand-50)] text-clinic-700"><Archive size={20}/></span><div><h2 className="text-lg font-bold text-ink-950" id="cash-closures-title">Cierres de caja</h2><p className="admin-muted text-xs sm:text-sm">Generados automáticamente por el servidor al terminar cada período.</p></div></div>
      {data && data.data.length ? <button className="cash-export" onClick={exportCsv} type="button"><Download aria-hidden="true" size={16}/>Exportar CSV de esta página</button> : null}
    </div>
    <div aria-label="Tipo de cierre" className="cash-type-switch" role="group">{CLOSURE_PERIODS.map((option) => <button aria-pressed={period === option.value} key={option.value} onClick={() => { setPeriod(option.value); setPage(1) }} type="button">{option.label}</button>)}</div>
    <p className="cash-closures-note">{period === 'todos' ? 'Se listan juntos cierres diarios, semanales, mensuales y anuales; sus períodos se superponen, por eso no se muestran totales.' : 'Cada fila corresponde a un período terminado.'} Si se corrige una actividad o un egreso de un período ya cerrado, el servidor recalcula su cierre.</p>
    {query.isError && !data ? <ErrorState description={errorMessage(query.error)} onRetry={() => { void query.refetch() }}/>
      : !data ? <LoadingState label="Cargando cierres de caja…" rows={3}/>
        : data.total === 0 ? <p className="cash-closures-empty">{period === 'todos' ? 'Aún no hay cierres de caja. El servidor los genera cuando termina cada período.' : `Aún no hay cierres ${periodName}.`}</p>
          : <>
            <div className="cash-closures-scroll" role="region" aria-label="Tabla de cierres de caja" tabIndex={0}>
              <table className="cash-closures-table">
                <caption className="sr-only">Cierres de caja: página {data.current_page} de {data.last_page}</caption>
                <thead><tr><th scope="col">Período</th><th scope="col">Rango</th><th className="is-num" scope="col">Ingresos</th><th className="is-num" scope="col">Egresos</th><th className="is-num" scope="col">Saldo</th><th className="is-num" scope="col">Actividades</th><th scope="col">Cerrado</th></tr></thead>
                <tbody>{data.data.map((closure) => <tr key={closure.id}>
                  <td><span className="cash-closure-kind" data-period={closure.periodo}>{closurePeriodLabel[closure.periodo]}</span></td>
                  <td>{rangeText(closure)}</td>
                  <td className="is-num">{formatCurrency(closure.ingresos)}</td>
                  <td className="is-num">{formatCurrency(closure.egresos)}</td>
                  <td className="is-num" data-negative={Number(closure.saldo) < 0}>{formatCurrency(closure.saldo)}</td>
                  <td className="is-num">{closure.cantidad_actividades}</td>
                  <td>{closure.cerrado_en ? formatDateTime(closure.cerrado_en) : 'Sin fecha'}{recalculated(closure) ? <span className="cash-closure-recalc"> · recalculado</span> : null}</td>
                </tr>)}</tbody>
              </table>
            </div>
            {data.last_page > 1 ? <Pagination className="cash-closures-pagination" hasNext={data.current_page < data.last_page} hasPrevious={data.current_page > 1} label="Páginas de cierres de caja" lastPage={data.last_page} onNext={() => setPage(data.current_page + 1)} onPrevious={() => setPage(data.current_page - 1)} page={data.current_page} summary={`${data.total} cierres`}/> : <p className="admin-meta mt-2 text-xs">{data.total} {data.total === 1 ? 'cierre' : 'cierres'}</p>}
            {query.isError ? <p className="text-sm text-red-700" role="alert">No se pudo actualizar; se muestra la última consulta.</p> : null}
          </>}
  </section>
}
