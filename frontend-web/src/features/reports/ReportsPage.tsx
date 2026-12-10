import { Download, GitCompareArrows, Globe2, Printer } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ErrorState } from '../../components/states/ErrorState'
import { Notice } from '../../components/ui/Notice'
import { useConfirmDialog } from '../../components/ui/useConfirmDialog'
import { LoadingState } from '../../components/states/LoadingState'
import { csvAmount, downloadCsv } from '../../utils/csvExport'
import { formatCurrency } from '../../utils/displayFormat'
import { getClinicalReport, getEconomicReport, getFinancialReport, getIncomeReport, type FinancialReport } from './reportService'
import { useClinicalQuery } from '../../services/clinicalQuery'
import { useClinicalViewState } from '../../services/clinicalViewState'
import type { QueryKey } from '@tanstack/react-query'
import { HorizontalBars, MonthlyColumns, SegmentedShare } from './ReportCharts'
import type { MonthPoint } from './reportChartUtils'
import { yearCoverage } from './reportCoverage'
import './reports.css'

type State<T> = { kind: 'loading' } | { kind: 'ready'; data: T } | { kind: 'error' }
type Scope = 'global' | 'anual'

function useReport<T>(key: QueryKey, request: (signal: AbortSignal) => Promise<T>, enabled = true) {
  const query = useClinicalQuery(key, request, { enabled })
  const state: State<T> = query.data ? { kind: 'ready', data: query.data } : query.isError ? { kind: 'error' } : { kind: 'loading' }
  return { state, retry: () => { void query.refetch() }, refreshError: query.data && query.isError }
}

const monthName = (mes: number) => new Intl.DateTimeFormat('es-EC', { month: 'long' }).format(new Date(2024, mes - 1, 1))
const capitalize = (value: string) => `${value.charAt(0).toUpperCase()}${value.slice(1)}`
const scopeLabel: Record<Scope, string> = { global: 'Histórico global', anual: 'Año seleccionado' }

function ReportPanel({ title, scope, description, actions, children, className = '' }: { title: string; scope: Scope; description: string; actions?: ReactNode; children: ReactNode; className?: string }) {
  const id = useId()
  return <section aria-labelledby={id} className={`admin-surface report-panel ${className}`}>
    <div className="report-panel-head">
      <div className="min-w-0"><span className={`report-scope report-scope-${scope}`}>{scope === 'global' ? <Globe2 aria-hidden="true" size={13}/> : null}{scopeLabel[scope]}</span><h2 className="report-panel-title" id={id}>{title}</h2><p className="report-panel-description">{description}</p></div>
      {actions ? <div className="report-panel-actions">{actions}</div> : null}
    </div>
    <div className="report-panel-body">{children}</div>
  </section>
}

function ReportState<T>({ state, retry, refreshError, children }: { state: State<T>; retry: () => void; refreshError?: boolean; children: (data: T) => ReactNode }) {
  if (state.kind === 'loading') return <LoadingState/>
  if (state.kind === 'error') return <ErrorState description="No fue posible cargar este reporte desde el servidor." onRetry={retry}/>
  return <>{refreshError ? <p className="mb-3 text-sm text-red-700" role="alert">No fue posible actualizar este reporte. <button className="dashboard-retry" onClick={retry} type="button">Reintentar</button></p> : null}{children(state.data)}</>
}

function Value({ label, value, tone, note }: { label: string; value: string; tone?: 'income' | 'expense' | 'balance'; note?: ReactNode }) {
  return <div className={`report-stat${tone ? ` report-stat-${tone}` : ''}`}><dt>{label}</dt><dd><span className="report-stat-value">{value}</span>{note ? <span className="report-stat-note">{note}</span> : null}</dd></div>
}

function CsvButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return <button aria-label={`Exportar CSV: ${label}`} className="report-action" disabled={disabled} onClick={onClick} type="button"><Download aria-hidden="true" size={15}/>CSV</button>
}

/** Variación frente al año anterior: solo con ambos años recibidos del servidor; sin base, no se inventa un porcentaje. */
function Delta({ current, previous, upIsGood, year }: { current: number; previous: number; upIsGood: boolean; year: number }) {
  const diff = Math.round((current - previous) * 100) / 100
  if (diff === 0) return <>Sin cambio frente a {year}</>
  const good = diff > 0 === upIsGood
  const pct = previous !== 0 ? ` (${diff > 0 ? '+' : ''}${(Math.round((diff / Math.abs(previous)) * 1000) / 10).toLocaleString('es-EC')} %)` : ''
  return <span className={good ? 'report-delta-good' : 'report-delta-bad'}>{diff > 0 ? '▲ +' : '▼ −'}{formatCurrency(Math.abs(diff))}{pct} frente a {year}</span>
}

/** Meses ordenados por su número (no por la posición en la respuesta). */
const byMonth = <T extends { mes: number }>(months: T[]): T[] => [...months].sort((a, b) => a.mes - b.mes)
const monthList = (months: number[]) => months.map((mes) => monthName(mes)).join(', ')
/** Suma de los meses recibidos; si un mes viniera repetido, cuenta una sola vez (el aviso de incompleto lo señala). */
const yearTotals = (report: FinancialReport) => [...new Map(report.meses.map((month) => [month.mes, month])).values()].reduce((sum, month) => ({ ingresos: sum.ingresos + Number(month.ingresos), egresos: sum.egresos + Number(month.egresos), saldo: sum.saldo + Number(month.saldo) }), { ingresos: 0, egresos: 0, saldo: 0 })

export function ReportsPage() {
  const financialPanel = useRef<HTMLDivElement>(null)
  const [financialVisible, setFinancialVisible] = useState(() => typeof IntersectionObserver === 'undefined')
  useEffect(() => {
    if (financialVisible) return
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) setFinancialVisible(true) }, { rootMargin: '120px' })
    if (financialPanel.current) observer.observe(financialPanel.current)
    return () => observer.disconnect()
  }, [financialVisible])
  const [yearInput, setYearInput] = useClinicalViewState('reports.yearInput', () => String(new Date().getFullYear()))
  const [year, setYear] = useClinicalViewState('reports.year', () => new Date().getFullYear())
  const [compare, setCompare] = useClinicalViewState('reports.compare', () => false)
  const [yearError, setYearError] = useState<string | null>(null)
  const printPending = useRef(false)
  const [printTick, setPrintTick] = useState(0)
  const [printWarning, setPrintWarning] = useState<string[] | null>(null)
  const { confirm, dialog: confirmDialog } = useConfirmDialog()
  const clinical = useReport(['reports', 'clinical'], getClinicalReport)
  const economic = useReport(['reports', 'economic'], getEconomicReport)
  const financial = useReport(['reports', 'financial', year], (signal) => getFinancialReport(year, signal), financialVisible)
  const previous = useReport(['reports', 'financial', year - 1], (signal) => getFinancialReport(year - 1, signal), financialVisible && compare)
  const income = useReport(['reports', 'income'], getIncomeReport)

  // Imprimir espera a que el reporte anual (diferido) esté disponible, para no imprimir un panel vacío.
  // Panels whose data is incomplete or failed when printing (they are listed in a notice that is also printed).
  const coverage = financial.state.kind === 'ready' ? yearCoverage(financial.state.data) : null
  const previousCoverage = compare && previous.state.kind === 'ready' ? yearCoverage(previous.state.data) : null
  const issues = [
    ...([['Reporte económico', economic.state], ['Reporte financiero anual', financial.state], ['Reporte clínico', clinical.state], ['Reporte de ingresos', income.state]] as const).filter(([, state]) => state.kind === 'error').map(([title]) => `${title}: no se pudo cargar`),
    ...(coverage && !coverage.complete ? [`Reporte financiero anual: ${coverage.missing.length ? `faltan ${monthList(coverage.missing)}` : 'meses repetidos'}`] : []),
    ...(compare && previous.state.kind === 'error' ? [`Comparación con ${year - 1}: no se pudo cargar`] : []),
    ...(previousCoverage && !previousCoverage.complete ? [`Comparación con ${year - 1}: datos incompletos`] : []),
  ]
  const waiting = [economic.state, financial.state, clinical.state, income.state, ...(compare ? [previous.state] : [])].some((state) => state.kind === 'loading')
  // Imprimir espera a TODAS las consultas visibles (incluido el reporte anual diferido y la comparación).
  useEffect(() => {
    if (!printPending.current || waiting) return
    printPending.current = false
    if (!issues.length) { window.print(); return }
    void confirm({ title: 'Hay reportes incompletos', message: <>Se imprimirá un aviso con lo que falta:<ul className="report-issues">{issues.map((issue) => <li key={issue}>{issue}</li>)}</ul></>, confirmLabel: 'Imprimir igualmente', cancelLabel: 'Cancelar', tone: 'primary' }).then((accepted) => {
      if (!accepted) return
      setPrintWarning(issues)
      window.setTimeout(() => window.print(), 0)
    })
  }, [printTick, waiting]) // eslint-disable-line react-hooks/exhaustive-deps -- issues se recalcula en cada render; solo importa al terminar la espera

  const points: MonthPoint[] = financial.state.kind === 'ready' ? byMonth(financial.state.data.meses).map((month) => ({ mes: month.mes, label: capitalize(monthName(month.mes)), ingresos: Number(month.ingresos), egresos: Number(month.egresos), saldo: Number(month.saldo) })) : []
  const previousTotals = compare && previous.state.kind === 'ready' && previousCoverage?.complete ? yearTotals(previous.state.data) : null

  return <div className="admin-reveal reports-page max-w-[1390px] space-y-5">
    <header className="reports-header">
      <div><p className="admin-kicker">Análisis del consultorio</p><h1 className="admin-page-title mt-1">Reportes</h1><p className="admin-body mt-1 text-sm sm:text-base">Indicadores del consultorio calculados con los registros guardados. Los paneles <strong>Histórico global</strong> acumulan todos los registros; el análisis anual usa el año seleccionado.</p></div>
      <button className="admin-secondary report-print" onClick={() => { printPending.current = true; setFinancialVisible(true); setPrintTick((value) => value + 1) }} type="button"><Printer aria-hidden="true" size={16}/>Imprimir</button>
    </header>

    {printWarning ? <Notice className="report-print-warning" onDismiss={() => setPrintWarning(null)} title="Impresión con reportes incompletos" tone="warning"><ul className="report-issues">{printWarning.map((issue) => <li key={issue}>{issue}</li>)}</ul></Notice> : null}
    <ReportPanel actions={economic.state.kind === 'ready' ? <CsvButton label="Reporte económico" onClick={() => { const data = economic.state.kind === 'ready' ? economic.state.data : null; if (data) downloadCsv('reporte-economico-global.csv', ['Indicador', 'Valor (USD)'], [['Ingresos', csvAmount(data.ingresos)], ['Egresos', csvAmount(data.egresos)], ['Saldo', csvAmount(data.saldo)]]) }}/> : null} description="Ingresos por actividades y egresos de Caja desde el primer registro." scope="global" title="Reporte económico">
      <ReportState {...economic}>{(data) => <dl className="report-stats report-stats-3"><Value label="Ingresos" tone="income" value={formatCurrency(data.ingresos)}/><Value label="Egresos" tone="expense" value={formatCurrency(data.egresos)}/><Value label="Saldo" tone="balance" value={formatCurrency(data.saldo)}/></dl>}</ReportState>
    </ReportPanel>

    <div ref={financialPanel}><ReportPanel actions={financial.state.kind === 'ready' ? <CsvButton label={`Reporte financiero ${year}`} onClick={() => {
      if (financial.state.kind !== 'ready') return
      const prev = previous.state.kind === 'ready' && compare ? previous.state.data.meses : null
      downloadCsv(`reporte-financiero-${year}.csv`, ['Mes', `Ingresos ${year}`, `Egresos ${year}`, `Saldo ${year}`, ...(prev ? [`Ingresos ${year - 1}`, `Egresos ${year - 1}`, `Saldo ${year - 1}`] : [])], byMonth(financial.state.data.meses).map((month) => [capitalize(monthName(month.mes)), csvAmount(month.ingresos), csvAmount(month.egresos), csvAmount(month.saldo), ...(prev ? (() => { const match = prev.find((item) => item.mes === month.mes); return match ? [csvAmount(match.ingresos), csvAmount(match.egresos), csvAmount(match.saldo)] : ['', '', ''] })() : [])]))
    }}/> : null} description="Ingresos, egresos y saldo de cada mes del año consultado." scope="anual" title="Reporte financiero anual">
      <div className="report-filters">
        <form className="report-year-form" noValidate onSubmit={(event) => { event.preventDefault(); const value = Number(yearInput); if (Number.isInteger(value) && value >= 1900 && value <= 9999) { setYearError(null); setYear(value); setFinancialVisible(true) } else setYearError('Ingresa un año entre 1900 y 9999.') }}>
          <div><label className="admin-meta block text-xs font-semibold" htmlFor="financial-year">Año</label><input aria-describedby={yearError ? 'financial-year-error' : undefined} aria-invalid={yearError ? true : undefined} className="admin-input mt-1 w-32" id="financial-year" max={9999} min={1900} onChange={(event) => setYearInput(event.target.value)} required type="number" value={yearInput}/></div>
          <button className="admin-primary report-submit" type="submit">Consultar</button>
        </form>
        <button aria-pressed={compare} className={`report-compare${compare ? ' is-on' : ''}`} onClick={() => setCompare(!compare)} type="button"><GitCompareArrows aria-hidden="true" size={16}/>Comparar con {year - 1}</button>
        {yearError ? <p className="w-full text-sm text-red-700" id="financial-year-error" role="alert">{yearError}</p> : null}
      </div>
      <ReportState {...financial}>{(data) => {
        const totals = yearTotals(data)
        const cover = yearCoverage(data)
        const partial = cover.complete ? '' : ' (parcial)'
        const sumNote = cover.complete ? 'Suma de los 12 meses' : `Suma de ${cover.received} de 12 meses recibidos`
        const compareNote = compare && previous.state.kind === 'ready' && !previousCoverage?.complete ? `Sin comparación: ${year - 1} llegó incompleto` : null
        return <>
          {!cover.complete ? <Notice title="Datos anuales incompletos" tone="warning">{cover.missing.length ? `El servidor no devolvió ${monthList(cover.missing)}.` : 'El servidor devolvió meses repetidos.'} Los totales corresponden solo a los meses recibidos.</Notice> : null}
          <dl className="report-stats report-stats-3">
            <Value label={`Ingresos ${data.anio}${partial}`} note={previousTotals && cover.complete ? <Delta current={totals.ingresos} previous={previousTotals.ingresos} upIsGood year={year - 1}/> : compareNote ?? sumNote} tone="income" value={formatCurrency(totals.ingresos)}/>
            <Value label={`Egresos ${data.anio}${partial}`} note={previousTotals && cover.complete ? <Delta current={totals.egresos} previous={previousTotals.egresos} upIsGood={false} year={year - 1}/> : compareNote ?? sumNote} tone="expense" value={formatCurrency(totals.egresos)}/>
            <Value label={`Saldo ${data.anio}${partial}`} note={previousTotals && cover.complete ? <Delta current={totals.saldo} previous={previousTotals.saldo} upIsGood year={year - 1}/> : compareNote ?? (cover.complete ? 'Ingresos menos egresos' : sumNote)} tone="balance" value={formatCurrency(totals.saldo)}/>
          </dl>
          {compare && previous.state.kind === 'loading' ? <p className="report-hint" role="status">Cargando {year - 1} para comparar…</p> : null}
          {compare && previous.state.kind === 'error' ? <p className="text-sm text-red-700" role="alert">No fue posible cargar {year - 1} para comparar. <button className="dashboard-retry" onClick={previous.retry} type="button">Reintentar</button></p> : null}
          <MonthlyColumns points={points} title={`Ingresos y egresos por mes de ${data.anio}`}/>
          <div aria-label={`Tabla mensual de ${data.anio}`} className="report-table-wrap" role="region" tabIndex={0}><table className="report-table">
            <thead><tr><th scope="col">Mes</th><th scope="col">Ingresos</th><th scope="col">Egresos</th><th scope="col">Saldo</th>{compare && previous.state.kind === 'ready' ? <th scope="col">Saldo {year - 1}</th> : null}</tr></thead>
            <tbody>{byMonth(data.meses).map((month) => <tr key={month.mes}><th scope="row">{capitalize(monthName(month.mes))}</th><td>{formatCurrency(month.ingresos)}</td><td>{formatCurrency(month.egresos)}</td><td className={Number(month.saldo) < 0 ? 'report-negative' : undefined}>{formatCurrency(month.saldo)}</td>{compare && previous.state.kind === 'ready' ? <td className="report-muted-cell">{(() => { const match = previous.state.data.meses.find((item) => item.mes === month.mes); return match ? formatCurrency(match.saldo) : 'Sin dato' })()}</td> : null}</tr>)}</tbody>
          </table></div>
        </>
      }}</ReportState>
    </ReportPanel></div>

    <div className="reports-grid">
      <ReportPanel actions={clinical.state.kind === 'ready' ? <CsvButton label="Reporte clínico" onClick={() => {
        if (clinical.state.kind !== 'ready') return
        const data = clinical.state.data
        downloadCsv('reporte-clinico-global.csv', ['Indicador', 'Valor'], [['Pacientes', data.total_pacientes], ['Historiales clínicos', data.historiales_clinicos], ['Actividades', data.total_actividades], ['Citas pendientes', data.citas.pendientes], ['Citas programadas', data.citas.programadas], ['Citas completadas', data.citas.completadas], ['Citas canceladas', data.citas.canceladas], ...data.actividades_frecuentes.map((item) => [`Actividad frecuente: ${item.actividad}`, item.cantidad])])
      }}/> : null} description="Pacientes, historiales, actividades y citas registradas." scope="global" title="Reporte clínico">
        <ReportState {...clinical}>{(data) => <>
          <dl className="report-stats report-stats-3"><Value label="Pacientes" value={String(data.total_pacientes)}/><Value label="Historiales clínicos" value={String(data.historiales_clinicos)}/><Value label="Actividades" value={String(data.total_actividades)}/></dl>
          <h3 className="report-subtitle">Citas médicas por estado</h3>
          <SegmentedShare label="Citas médicas por estado" parts={[{ name: 'Pendientes', value: data.citas.pendientes, color: 'var(--ds-slate-400)' }, { name: 'Programadas', value: data.citas.programadas, color: 'var(--ds-info-700)' }, { name: 'Completadas', value: data.citas.completadas, color: 'var(--ds-success-700)' }, { name: 'Canceladas', value: data.citas.canceladas, color: 'var(--ds-danger-600)' }]}/>
          <h3 className="report-subtitle">Actividades frecuentes</h3>
          {data.actividades_frecuentes.length ? <HorizontalBars format={(value) => `${value} ${value === 1 ? 'vez' : 'veces'}`} items={data.actividades_frecuentes.map((item) => ({ name: item.actividad, value: item.cantidad }))} label="Actividades frecuentes"/> : <p className="report-hint">No hay actividades registradas en este reporte.</p>}
        </>}</ReportState>
      </ReportPanel>

      <ReportPanel actions={income.state.kind === 'ready' && income.state.data.por_actividad.length ? <CsvButton label="Reporte de ingresos" onClick={() => { if (income.state.kind === 'ready') downloadCsv('reporte-ingresos-global.csv', ['Actividad', 'Cantidad', 'Total (USD)'], income.state.data.por_actividad.map((item) => [item.actividad, item.cantidad, csvAmount(item.total)])) }}/> : null} description="Ingresos acumulados por tipo de actividad." scope="global" title="Reporte de ingresos">
        <ReportState {...income}>{(data) => <>
          <dl className="report-stats"><Value label="Total de ingresos" tone="income" value={formatCurrency(data.total_ingresos)}/></dl>
          <h3 className="report-subtitle">Ingresos por actividad</h3>
          {data.por_actividad.length ? <>
            <HorizontalBars format={formatCurrency} items={data.por_actividad.map((item) => ({ name: item.actividad, value: Number(item.total), detail: `${item.cantidad} ${item.cantidad === 1 ? 'registro' : 'registros'}` }))} label="Ingresos por actividad"/>
            <div aria-label="Tabla de ingresos por actividad" className="report-table-wrap mt-4" role="region" tabIndex={0}><table className="report-table"><thead><tr><th scope="col">Actividad</th><th scope="col">Cantidad</th><th scope="col">Total</th></tr></thead><tbody>{data.por_actividad.map((item) => <tr key={item.actividad}><th scope="row">{item.actividad}</th><td>{item.cantidad}</td><td>{formatCurrency(item.total)}</td></tr>)}</tbody></table></div>
          </> : <p className="report-hint">No hay ingresos por actividad registrados.</p>}
        </>}</ReportState>
      </ReportPanel>
    </div>
    {confirmDialog}
  </div>
}
