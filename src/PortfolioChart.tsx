import { fmt } from './demo'
import { roundStep, useScrub } from './scrub'
import { shortWon } from './AgeChart'

export type Line = { name: string; color: string; dot: string; path: number[] }

/** Assets of each portfolio by year, with the deposits as a dashed line. */
export function PortfolioChart({
  lines,
  start,
  monthly,
}: {
  lines: Line[]
  start: number
  monthly: number
}) {
  const { width, at, bind } = useScrub()
  const months = lines[0].path.length - 1
  // Short plans are easier to read by month.
  const each = months > 24 ? 12 : 1
  const last = months / each
  const cursor = Math.min(at ?? last, last)
  const height = 250
  const [left, right, top, bottom] = [2, width - 54, 12, height - 24]
  const paid = (i: number) => start + monthly * i * each
  const steps = Array.from({ length: last + 1 }, (_, i) => i)
  const peak = Math.max(1, paid(last), ...lines.flatMap((l) => l.path))
  const step = roundStep(peak)
  const x = (i: number) => left + ((right - left) * i) / last
  const y = (n: number) => bottom - ((bottom - top) * n) / (step * 4)
  const draw = (value: (i: number) => number) =>
    steps.map((i) => x(i) + ',' + y(value(i))).join(' ')
  const when = (i: number) =>
    i ? (each === 12 ? `${i}년 뒤` : `${i}개월 뒤`) : '시작'
  const text = [
    when(cursor),
    ...lines.map((l) => `${l.name} ${fmt(l.path[cursor * each])}원`),
    `넣은 돈 ${fmt(paid(cursor))}원`,
  ].join(' · ')
  return (
    <>
      <div className="folioReadout" aria-hidden="true">
        <b>{when(cursor)}</b>
        {lines.map((l) => (
          <span key={l.name}>
            <i style={{ color: l.color }}>
              {l.dot} {l.name}
            </i>{' '}
            {fmt(l.path[cursor * each])}원
          </span>
        ))}
        <span className="folioPaid">넣은 돈 {fmt(paid(cursor))}원</span>
      </div>
      <div
        {...bind(steps.map(x), cursor)}
        className="pensionChart"
        aria-label="포트폴리오별 평가액"
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={cursor}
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
          <polyline
            points={draw(paid)}
            fill="none"
            stroke="#7385a3"
            strokeWidth="1.8"
            strokeDasharray="6 5"
          />
          {lines.map((l) => (
            <polyline
              key={l.name}
              points={draw((i) => l.path[i * each])}
              fill="none"
              stroke={l.color}
              strokeWidth="2"
              strokeLinejoin="round"
            />
          ))}
          <line
            x1={x(cursor)}
            x2={x(cursor)}
            y1={top}
            y2={bottom}
            stroke="#a9b5c9"
            strokeDasharray="3 3"
          />
          {lines.map((l) => (
            <text
              key={l.name}
              className="folioDot"
              x={x(cursor)}
              y={y(l.path[cursor * each]) + 5}
              textAnchor="middle"
              style={{ fill: l.color }}
            >
              {l.dot}
            </text>
          ))}
          {[0, last].map((i) => (
            <text
              key={i}
              x={x(i)}
              y={height - 4}
              textAnchor={i ? 'end' : 'start'}
            >
              {when(i)}
            </text>
          ))}
        </svg>
      </div>
    </>
  )
}
