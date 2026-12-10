import { useEffect, useId, useRef, useState } from 'react'
import { formatCurrency } from '../../utils/displayFormat'
import { CATEGORY_COLORS, SERIES, niceTicks, type MonthPoint } from './reportChartUtils'

const compactUsd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 })
const axisLabel = (value: number) => (value >= 10000 ? compactUsd.format(value) : `$${value.toLocaleString('en-US')}`)

/**
 * Columnas agrupadas de ingresos y egresos por mes (un solo eje en USD; el saldo va en la descripción y en la tabla).
 * Cada mes es enfocable y muestra el mismo detalle con el puntero o con el teclado.
 */
export function MonthlyColumns({ points, title }: { points: MonthPoint[]; title: string }) {
  const [active, setActive] = useState<number | null>(null)
  const descriptionId = useId()
  const canvas = useRef<HTMLDivElement>(null)
  // Se mide el ancho real: altura fija y texto a tamaño natural en cualquier resolución (sin escalar el SVG).
  const [measured, setMeasured] = useState(720)
  useEffect(() => {
    const element = canvas.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => { if (entry.contentRect.width > 0) setMeasured(Math.round(entry.contentRect.width)) })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  const width = Math.max(280, measured), height = 240, left = 52, right = 8, top = 12, bottom = 28
  const plotWidth = width - left - right, plotHeight = height - top - bottom
  const max = Math.max(0, ...points.flatMap((point) => [point.ingresos, point.egresos]))
  const ticks = niceTicks(max)
  const scaleMax = ticks[ticks.length - 1] || 1
  const band = plotWidth / points.length
  const bar = Math.min(16, (band - 10) / 2)
  const y = (value: number) => top + plotHeight - (value / scaleMax) * plotHeight
  const current = active === null ? null : points[active]
  const empty = max === 0
  return <figure className="report-chart">
    <div className="report-chart-legend" aria-hidden="true"><span><i style={{ background: SERIES.ingresos }}/>Ingresos</span><span><i style={{ background: SERIES.egresos }}/>Egresos</span></div>
    <div className="report-chart-canvas" onPointerLeave={() => setActive(null)} ref={canvas}>
      <svg aria-describedby={descriptionId} aria-label={title} className="report-chart-svg" height={height} role="group" viewBox={`0 0 ${width} ${height}`} width={width}>
        {ticks.map((tick) => <g aria-hidden="true" key={tick}><line className="report-grid" x1={left} x2={width - right} y1={y(tick)} y2={y(tick)}/><text className="report-axis" textAnchor="end" x={left - 8} y={y(tick) + 4}>{axisLabel(tick)}</text></g>)}
        {points.map((point, index) => {
          const x = left + index * band + (band - bar * 2 - 2) / 2
          const column = (value: number, offset: number, color: string) => {
            const h = Math.max(0, y(0) - y(value))
            if (h <= 0) return null
            const r = Math.min(4, h, bar / 2)
            const x0 = x + offset, y0 = y(value), x1 = x0 + bar, base = y(0)
            // 4 px redondeados en el extremo del dato, recto en la línea base.
            return <path d={`M${x0},${base} V${y0 + r} Q${x0},${y0} ${x0 + r},${y0} H${x1 - r} Q${x1},${y0} ${x1},${y0 + r} V${base} Z`} fill={color}/>
          }
          const summary = `${point.label}: ingresos ${formatCurrency(point.ingresos)}, egresos ${formatCurrency(point.egresos)}, saldo ${formatCurrency(point.saldo)}`
          return <g aria-label={summary} className={active === index ? 'report-month is-active' : 'report-month'} key={point.mes} onBlur={() => setActive(null)} onFocus={() => setActive(index)} onPointerEnter={() => setActive(index)} role="img" tabIndex={0}>
            <rect className="report-hit" height={plotHeight + top} width={band} x={left + index * band} y={0}/>
            {column(point.ingresos, 0, SERIES.ingresos)}
            {column(point.egresos, bar + 2, SERIES.egresos)}
            <text aria-hidden="true" className="report-axis" textAnchor="middle" x={left + index * band + band / 2} y={height - 8}>{band < 34 ? point.label.charAt(0) : point.label.slice(0, 3)}</text>
          </g>
        })}
        <line aria-hidden="true" className="report-baseline" x1={left} x2={width - right} y1={y(0)} y2={y(0)}/>
      </svg>
      {current ? <div className="report-tooltip" role="presentation" style={{ left: `${Math.min(width - 92, Math.max(92, left + ((active ?? 0) + 0.5) * band))}px` }}>
        <strong>{current.label}</strong>
        <span><i style={{ background: SERIES.ingresos }}/><b>{formatCurrency(current.ingresos)}</b> Ingresos</span>
        <span><i style={{ background: SERIES.egresos }}/><b>{formatCurrency(current.egresos)}</b> Egresos</span>
        <span className="report-tooltip-balance"><b>{formatCurrency(current.saldo)}</b> Saldo</span>
      </div> : null}
      {empty ? <p className="report-chart-empty">Sin ingresos ni egresos registrados en este año.</p> : null}
    </div>
    <figcaption className="sr-only" id={descriptionId}>Los valores exactos de cada mes están en la tabla siguiente.</figcaption>
  </figure>
}

/** Barras horizontales de una sola serie (sin leyenda: el título la nombra). Valor al final de cada barra. */
export function HorizontalBars({ items, format, label }: { items: { name: string; value: number; detail?: string }[]; format: (value: number) => string; label: string }) {
  const max = Math.max(0, ...items.map((item) => item.value))
  return <ul aria-label={label} className="report-hbars">{items.map((item) => <li key={item.name}>
    <span className="report-hbar-name" title={item.name}>{item.name}</span>
    <span className="report-hbar-track"><span className="report-hbar-fill" style={{ width: max > 0 ? `${Math.max(2, (item.value / max) * 100)}%` : '0%' }}/></span>
    <span className="report-hbar-value"><b>{format(item.value)}</b>{item.detail ? <small>{item.detail}</small> : null}</span>
  </li>)}</ul>
}

/** Un todo dividido en partes (citas por estado): barra segmentada + leyenda con recuento y porcentaje. */
export function SegmentedShare({ parts, label }: { parts: { name: string; value: number; color?: string }[]; label: string }) {
  const colorOf = (index: number) => parts[index].color ?? CATEGORY_COLORS[index % CATEGORY_COLORS.length]
  const total = parts.reduce((sum, part) => sum + part.value, 0)
  const percent = (value: number) => (total > 0 ? Math.round((value / total) * 1000) / 10 : 0)
  return <div className="report-share">
    {total > 0 ? <div aria-hidden="true" className="report-share-bar">{parts.map((part, index) => part.value > 0 ? <span key={part.name} style={{ background: colorOf(index), flexGrow: part.value }} title={`${part.name}: ${part.value}`}/> : null)}</div> : <div aria-hidden="true" className="report-share-bar is-empty"/>}
    <dl aria-label={label} className="report-share-legend">{parts.map((part, index) => <div key={part.name}><dt><i aria-hidden="true" style={{ background: colorOf(index) }}/>{part.name}</dt><dd><b>{part.value}</b><span>{percent(part.value).toLocaleString('es-EC')} %</span></dd></div>)}</dl>
  </div>
}
