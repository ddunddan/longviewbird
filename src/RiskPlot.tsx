import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { moveMonths, type Analysis } from './drawdown.ts'
import { pct } from './demo'
import { strideOf, thin } from './thin'
export const usdPrice = (v: number) =>
  '$' +
  v.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: v < 1 ? 6 : 2,
  })

export function RiskPlot({ analysis }: { analysis: Analysis }) {
  const { points, events, threshold } = analysis
  const el = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(800)
  const [years, zoom] = useState(0)
  const [index, mark] = useState<number | null>(null)
  useLayoutEffect(() => {
    const target = el.current!
    const watcher = new ResizeObserver(() => setWidth(target.clientWidth))
    watcher.observe(target)
    return () => watcher.disconnect()
  }, [])
  const mobile = width < 560
  const height = mobile ? 202 : 256,
    top = 12,
    bottom = height - 26,
    left = 6,
    right = Math.max(12, width - (mobile ? 42 : 52))
  const end = points.length - 1
  const offsets = useMemo(
    () =>
      [1, 3, 5, 0]
        .map((span) => {
          if (!span) return { span, offset: 0 }
          const cutoff = moveMonths(analysis.last, -12 * span)
          return { span, offset: points.findIndex((p) => p.date >= cutoff) }
        })
        .filter((x) => !x.span || x.offset > 0),
    [analysis, points],
  )
  const start = offsets.find((x) => x.span === years)?.offset ?? 0
  const axis = useMemo(() => {
    const max = Math.max(threshold, ...points.slice(start).map((p) => -p.drop))
    const step =
      [0.005, 0.01, 0.02, 0.025, 0.05, 0.075, 0.1, 0.125, 0.15, 0.2, 0.25].find(
        (x) => x * 4 >= max,
      ) ?? 0.25
    const x = (i: number) =>
      left + ((i - start) / Math.max(1, end - start)) * (right - left)
    const y = (drop: number) => top - (drop / (step * 4)) * (bottom - top)
    const hits = new Set(events.map((e) => e.hitDate))
    const lows = new Set(events.map((e) => e.lowDate))
    const shown = points.slice(start)
    // The marked days, the lowest day after each and the one being looked at.
    const keep = shown.flatMap((p, i) =>
      hits.has(p.date) || lows.has(p.date) || i + start === index ? [i] : [],
    )
    const line = thin(
      shown.map((p) => p.drop),
      right - left,
      keep,
    )
      .map((i) => x(i + start).toFixed(2) + ',' + y(shown[i].drop).toFixed(2))
      .join(' ')
    const markers = points.flatMap((p, i) =>
      i >= start && hits.has(p.date)
        ? [{ x: x(i), y: y(p.drop), date: p.date }]
        : [],
    )
    return { step, x, y, line, markers }
  }, [points, events, start, end, top, right, bottom, threshold, index])
  const stride = strideOf(end - start + 1, right - left)
  const { x, y, step, line, markers } = axis
  const at = index ?? end
  const point = points[at]
  const text =
    point.date + ' · ' + usdPrice(point.price) + ' · ' + pct(point.drop)
  const move = (clientX: number) => {
    const fraction =
      (clientX - el.current!.getBoundingClientRect().left - left) /
      (right - left)
    mark(
      Math.max(
        start,
        Math.min(end, Math.round(start + (end - start) * fraction)),
      ),
    )
  }
  const ticks = Math.min(end - start, mobile ? 2 : 5)
  return (
    <>
      <div className="toolbar">
        <div className="keys">
          <span>
            <i />
            낙폭
          </span>
          <span>
            <i className="crossDot" />
            최초 도달
          </span>
        </div>
        <div className="period">
          {offsets.map(({ span }) => (
            <button
              key={span}
              aria-pressed={years === span}
              onClick={() => {
                zoom(span)
                mark(null)
              }}
            >
              {span ? span + '년' : '전체'}
            </button>
          ))}
        </div>
      </div>
      <div
        className="plot"
        ref={el}
        role="slider"
        tabIndex={0}
        aria-label="일별 낙폭 탐색"
        aria-valuemin={start}
        aria-valuemax={end}
        aria-valuenow={at}
        aria-valuetext={text}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          move(e.clientX)
        }}
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse' || e.buttons) move(e.clientX)
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') mark(null)
        }}
        onPointerCancel={() => mark(null)}
        onBlur={() => mark(null)}
        onKeyDown={(e) => {
          const keys: Record<string, number> = {
            ArrowLeft: at - 1,
            ArrowRight: at + 1,
            ArrowUp: at + 1,
            ArrowDown: at - 1,
            PageDown: at - 21,
            PageUp: at + 21,
            Home: start,
            End: end,
          }
          if (e.key === 'Escape') mark(null)
          if (Object.hasOwn(keys, e.key)) {
            e.preventDefault()
            mark(Math.min(end, Math.max(start, keys[e.key])))
          }
        }}
      >
        <svg width="100%" height={height} aria-hidden="true">
          <defs>
            <linearGradient id="riskFill" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="#316bfe" stopOpacity=".04" />
              <stop offset="1" stopColor="#316bfe" stopOpacity=".21" />
            </linearGradient>
          </defs>
          {[0, 1, 2, 3, 4].map((i) => (
            <g key={i}>
              <line
                x1={left}
                x2={right}
                y1={y(-step * i)}
                y2={y(-step * i)}
                stroke="#e1e7f1"
                strokeDasharray="4 4"
              />
              <text x={width} y={y(-step * i) + 4} textAnchor="end">
                {i ? '−' : ''}
                {Number((step * i * 100).toFixed(1))}%
              </text>
            </g>
          ))}
          {Array.from({ length: ticks + 1 }, (_, i) => {
            const k = start + Math.round(((end - start) * i) / (ticks || 1))
            return (
              <text
                key={i}
                x={x(k)}
                y={height - 2}
                textAnchor={i === 0 ? 'start' : i === ticks ? 'end' : 'middle'}
              >
                {points[k].date.slice(0, 7).replace('-', '.')}
              </text>
            )
          })}
          <polygon
            fill="url(#riskFill)"
            points={left + ',' + top + ' ' + line + ' ' + x(end) + ',' + top}
          />
          <polyline
            stroke="#2965ed"
            strokeWidth="1.4"
            strokeLinejoin="round"
            fill="none"
            points={line}
          />
          {threshold > 0 && (
            <line
              x1={left}
              x2={right}
              y1={y(-threshold)}
              y2={y(-threshold)}
              stroke="#ae6814"
              strokeDasharray="5 4"
            />
          )}
          {markers.map((m) => (
            <circle
              key={m.date}
              cx={m.x}
              cy={m.y}
              r={3.7}
              fill="#ae5b08"
              stroke="white"
              strokeWidth={1.1}
            />
          ))}
          {index !== null && (
            <line
              x1={x(at)}
              x2={x(at)}
              y1={top}
              y2={bottom}
              stroke="#465976"
              strokeDasharray="4 3"
            />
          )}
          <circle
            cx={x(at)}
            cy={y(point.drop)}
            r="5"
            stroke="white"
            strokeWidth="1.5"
            fill="#164edb"
          />
        </svg>
      </div>
      <div className="bounds riskBounds">
        {index !== null ? (
          <>
            <b>{text}</b>
            <button
              className="bare"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => mark(null)}
            >
              초기화
            </button>
          </>
        ) : (
          <>
            <span>
              {points[start].date} – {analysis.last}
            </span>
            <span>
              도달 {markers.length}건 표시
              {stride > 1 && ` · 선은 ${stride}거래일 간격`}
            </span>
          </>
        )}
      </div>
    </>
  )
}
