import { useEffect, useRef, useState } from 'react'
import type { Pension, PensionResult } from './pension'
import { fmt } from './demo'

export const shortWon = (n: number) =>
  n >= 1e12
    ? (n / 1e12).toFixed(1) + '조'
    : n >= 1e8
      ? (n / 1e8).toFixed(1) + '억'
      : fmt(n / 1e4) + '만'

/** Balance at each birthday year, rising while saving and falling while paid. */
export function PensionChart({ p, r }: { p: Pension; r: PensionResult }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(640)
  const [at, setAt] = useState<number | null>(null)
  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setWidth(e.contentRect.width))
    watch.observe(box.current!)
    return () => watch.disconnect()
  }, [])
  let paid = 0
  const points = r.rows.map((row, i) => {
    const point = {
      age: row.age,
      value: row.opening,
      paid: i ? paid : row.opening,
    }
    paid += row.paidIn
    return point
  })
  points.push({
    age: p.start + p.payout,
    value: r.rows.at(-1)!.closing,
    paid,
  })
  const last = points.length - 1
  const seam = p.start - p.age
  const cursor = Math.min(at ?? seam, last)
  const height = 250
  const [left, right, top, bottom] = [2, width - 46, 26, height - 24]
  const peak = Math.max(...points.map((q) => Math.max(q.value, q.paid)))
  // Four even steps of a round number.
  const unit = 10 ** Math.floor(Math.log10(peak / 4))
  const step =
    [1, 1.5, 2, 2.5, 3, 4, 5, 10].find((n) => n * unit * 4 >= peak)! * unit
  const x = (i: number) => left + ((right - left) * i) / last
  const y = (n: number) => bottom - ((bottom - top) * n) / (step * 4)
  const path = (from: number, to: number, key: 'value' | 'paid') =>
    points
      .slice(from, to + 1)
      .map((q, i) => x(from + i) + ',' + y(q[key]))
      .join(' ')
  const area = (from: number, to: number) =>
    `${x(from)},${y(0)} ${path(from, to, 'value')} ${x(to)},${y(0)}`
  const spot = points[cursor]
  const text = `만 ${spot.age}세 · 잔액 ${fmt(spot.value)}원 · 낸 돈 ${fmt(spot.paid)}원`
  const move = (clientX: number) => {
    const from = box.current!.getBoundingClientRect().left + left
    const i = Math.round(((clientX - from) / (right - left)) * last)
    setAt(Math.max(0, Math.min(last, i)))
  }
  const labels = [0, seam, last].filter(
    (i, n, all) => n !== 1 || (x(i) - x(all[0]) > 60 && x(last) - x(i) > 60),
  )
  return (
    <>
      <p className="pensionReadout" aria-hidden="true">
        <b>만 {spot.age}세</b> 잔액 {fmt(spot.value)}원
        <span>낸 돈 {fmt(spot.paid)}원</span>
      </p>
      <div
        ref={box}
        className="pensionChart"
        role="slider"
        tabIndex={0}
        aria-label="나이별 연금저축 잔액"
        aria-valuemin={p.age}
        aria-valuemax={p.start + p.payout}
        aria-valuenow={spot.age}
        aria-valuetext={text}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          move(e.clientX)
        }}
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse' || e.buttons) move(e.clientX)
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') setAt(null)
        }}
        onBlur={() => setAt(null)}
        onKeyDown={(e) => {
          const keys: Record<string, number | null> = {
            ArrowLeft: cursor - 1,
            ArrowDown: cursor - 1,
            ArrowRight: cursor + 1,
            ArrowUp: cursor + 1,
            Home: 0,
            End: last,
            Escape: null,
          }
          if (!Object.hasOwn(keys, e.key)) return
          e.preventDefault()
          const k = keys[e.key]
          setAt(k === null ? null : Math.max(0, Math.min(last, k)))
        }}
      >
        <svg width="100%" height={height} aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <g key={i}>
              <line
                x1={left}
                x2={right}
                y1={y(i * step)}
                y2={y(i * step)}
                stroke="#e1e7f1"
              />
              <text x={width - 1} y={y(i * step) + 4} textAnchor="end">
                {i ? shortWon(i * step) : '0'}
              </text>
            </g>
          ))}
          <polygon points={area(0, seam)} fill="#2864f6" opacity=".14" />
          <polygon points={area(seam, last)} fill="#2864f6" opacity=".06" />
          <polyline
            points={path(0, seam, 'paid')}
            fill="none"
            stroke="#7385a3"
            strokeWidth="1.8"
            strokeDasharray="6 5"
          />
          <polyline
            points={path(0, last, 'value')}
            fill="none"
            stroke="#2864f6"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <line
            x1={x(seam)}
            x2={x(seam)}
            y1={top - 8}
            y2={bottom}
            stroke="#a9b5c9"
          />
          <text
            x={x(seam) + (seam > last / 2 ? -7 : 7)}
            y={top - 10}
            textAnchor={seam > last / 2 ? 'end' : 'start'}
          >
            {p.start}세 연금 시작
          </text>
          {at !== null && (
            <line
              x1={x(cursor)}
              x2={x(cursor)}
              y1={top}
              y2={bottom}
              stroke="#2059e1"
              strokeDasharray="3 3"
            />
          )}
          <circle
            cx={x(cursor)}
            cy={y(spot.value)}
            r="5"
            fill="#2864f6"
            stroke="#fff"
            strokeWidth="2"
          />
          {labels.map((i) => (
            <text
              key={i}
              x={x(i)}
              y={height - 4}
              textAnchor={i === 0 ? 'start' : i === last ? 'end' : 'middle'}
            >
              {points[i].age}세
            </text>
          ))}
        </svg>
      </div>
      <div className="pensionKeys">
        <span>계좌 잔액</span>
        <span>낸 돈</span>
      </div>
    </>
  )
}
