import type { Pension, PensionResult } from './pension'
import { AgeChart, type AgePoint } from './AgeChart'

/** Balance at each birthday year of the pension plan. */
export function PensionChart({ p, r }: { p: Pension; r: PensionResult }) {
  let paid = 0
  const point = (at: number, value: number, dash: number): AgePoint => ({
    at,
    label: `만 ${at}세`,
    value,
    dash,
  })
  const points = r.rows.map((row, i) => {
    const q = point(row.age, row.opening, i ? paid : row.opening)
    paid += row.paidIn
    return q
  })
  points.push(point(p.start + p.payout, r.rows.at(-1)!.closing, paid))
  return (
    <AgeChart
      points={points}
      seam={p.start - p.age}
      mark={`${p.start}세 연금 시작`}
      label="나이별 연금저축 잔액"
      names={{ value: '잔액', line: '계좌 잔액', dash: '낸 돈' }}
    />
  )
}
