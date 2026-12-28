import { fmt } from './demo'
import { roundStep, useScrub } from './scrub'

export const shortWon = (n: number) =>
  n >= 1e12
    ? (n / 1e12).toFixed(1) + '조'
    : n >= 1e8
      ? (n / 1e8).toFixed(1) + '억'
      : fmt(n / 1e4) + '만'

export type AgePoint = {
  at: number // age or year, with a fraction inside a year
  label: string
  value: number
  dash?: number
  color?: string // marks an event on the line
}

/** Money by age, rising while saving and falling while spent. */
export function AgeChart({
  points,
  seam,
  mark,
  label,
  names,
  whole = false,
  tick = (at) => `${at}세`,
}: {
  points: AgePoint[]
  seam: number // index where saving ends
  mark: string
  label: string
  names: { value: string; line: string; dash: string }
  whole?: boolean // keep the dashed line after the seam
  tick?: (at: number) => string // whole years on the axis
}) {
  const { width, at, bind } = useScrub()
  const last = points.length - 1
  const cursor = Math.min(at ?? seam, last)
  const height = 250
  const [left, right, top, bottom] = [2, width - 46, 26, height - 24]
  const peak = Math.max(1, ...points.map((q) => Math.max(q.value, q.dash ?? 0)))
  const step = roundStep(peak)
  const span = points[last].at - points[0].at
  const x = (i: number) =>
    left + ((right - left) * (points[i].at - points[0].at)) / span
  const y = (n: number) => bottom - ((bottom - top) * n) / (step * 4)
  const path = (from: number, to: number, key: 'value' | 'dash') =>
    points
      .slice(from, to + 1)
      .map((q, i) => x(from + i) + ',' + y(q[key] ?? 0))
      .join(' ')
  const area = (from: number, to: number) =>
    `${x(from)},${y(0)} ${path(from, to, 'value')} ${x(to)},${y(0)}`
  const spot = points[cursor]
  const text = [
    spot.label,
    `${names.value} ${fmt(spot.value)}원`,
    spot.dash !== undefined && `${names.dash} ${fmt(spot.dash)}원`,
  ]
    .filter(Boolean)
    .join(' · ')
  const labels = [0, seam, last].filter(
    (i, n, all) => n !== 1 || (x(i) - x(all[0]) > 60 && x(last) - x(i) > 60),
  )
  return (
    <>
      <p className="pensionReadout" aria-hidden="true">
        <b>{spot.label}</b> {names.value} {fmt(spot.value)}원
        {spot.dash !== undefined && (
          <span>
            {names.dash} {fmt(spot.dash)}원
          </span>
        )}
      </p>
      <div
        {...bind(
          points.map((_, i) => x(i)),
          cursor,
        )}
        className="pensionChart"
        aria-label={label}
        aria-valuemin={points[0].at}
        aria-valuemax={points[last].at}
        aria-valuenow={Number(spot.at.toFixed(2))}
        aria-valuetext={text}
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
            points={path(0, whole ? last : seam, 'dash')}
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
            x={x(seam) + (x(seam) > width / 2 ? -7 : 7)}
            y={top - 10}
            textAnchor={x(seam) > width / 2 ? 'end' : 'start'}
          >
            {mark}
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
          {points.map(
            (q, i) =>
              q.color && (
                <circle
                  key={i}
                  cx={x(i)}
                  cy={y(q.value)}
                  r="4"
                  fill={q.color}
                  stroke="#fff"
                  strokeWidth="1.5"
                />
              ),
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
              {tick(Math.floor(points[i].at))}
            </text>
          ))}
        </svg>
      </div>
      <div className="pensionKeys">
        <span>{names.line}</span>
        <span>{names.dash}</span>
      </div>
    </>
  )
}
