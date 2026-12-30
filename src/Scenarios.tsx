import { useDeferredValue, useMemo } from 'react'
import { ChevronDown } from 'lucide-react'
import { periodName } from './period'
import {
  detailOf,
  fmt,
  label,
  pct,
  scenarioPlans,
  simulate,
  type Plan,
  type Row,
} from './demo'

export const spreads = [1, 2, 3]
export type Scenario = {
  id: string
  name: string
  color: string
  plan: Plan
  rows: Row[]
}
const colors = { low: '#d9622b', mid: '#2864f6', high: '#0f9a83' }

/** Low, entered and high growth. Null until the current plan is calculated. */
export function useScenarios(plan: Plan, rows: Row[], spread: number) {
  const request = useMemo(() => ({ plan, rows, spread }), [plan, rows, spread])
  // The entered plan paints first. Two more ledgers follow without blocking it.
  const settled = useDeferredValue(request, null)
  const list = useMemo<Scenario[] | null>(
    () =>
      settled?.plan.future
        ? scenarioPlans(settled.plan, settled.spread).map((s) => ({
            ...s,
            color: colors[s.id],
            rows:
              s.plan === settled.plan ? settled.rows : simulate(s.plan).rows,
          }))
        : null,
    [settled],
  )
  return settled?.plan === plan ? list : null
}

const short = (n: number, usd: boolean) =>
  usd
    ? '$' +
      n.toLocaleString('ko-KR', {
        notation: 'compact',
        maximumSignificantDigits: 3,
      })
    : n >= 1e15
      ? fmt(n)
      : n >= 1e12
        ? (n / 1e12).toFixed(1) + '조'
        : n >= 1e8
          ? (n / 1e8).toFixed(1) + '억'
          : fmt(n / 1e4) + '만'

function rates(p: Plan) {
  const detail = detailOf(p)
  return detail
    ? Object.entries(detail.rates)
        .map(([id, r]) => `${label(id)} ${r.price}%`)
        .join(' · ')
    : `연 ${p.rate}%`
}

export function Scenarios({
  list,
  spread,
  setSpread,
  usd,
  months,
}: {
  /** The moment to compare at. */
  months: number
  list: Scenario[] | null
  spread: number
  setSpread: (n: number) => void
  usd: boolean
}) {
  const ends = list?.map((s) => ({ ...s, last: s.rows[months] }))
  const value = (r: Row) => (usd ? r.usd : r.value)
  const total = list ? list[0].rows.length - 1 : 0
  const years = total / 12
  return (
    <section className="scenarios surface" aria-labelledby="scenarioTitle">
      <div className="scenarioHead">
        <h2 id="scenarioTitle">
          {total > months && periodName(months) + ' '}비관·보통·낙관 비교
        </h2>
        <div className="seg" role="group" aria-label="보통과의 수익률 차이">
          {spreads.map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={n === spread}
              onClick={() => setSpread(n)}
            >
              ±{n}%p
            </button>
          ))}
        </div>
      </div>
      <p>
        보통은 직접 정한 수익률입니다. 비관과 낙관은 연 가격수익률만 낮추고
        높였으며 납입액, 배당률, 환율은 같습니다.
      </p>
      <div className="scenarioCards" aria-live="polite" aria-busy={!ends}>
        {ends ? (
          ends.map(({ id, name, color, plan, last }) => (
            <div key={id} className="scenarioCard">
              <h3>
                <i style={{ background: color }} aria-hidden="true" />
                {name}
              </h3>
              <small>{rates(plan)}</small>
              <b>{usd ? '$' + fmt(last.usd) : fmt(last.value) + '원'}</b>
              <span>
                원금 대비{' '}
                {pct(
                  usd
                    ? last.usd / last.usdPaid - 1
                    : last.value / last.paid - 1,
                )}
              </span>
              <span>
                {last.takeHome === null
                  ? '세후 금액 계산 안 함'
                  : `${plan.account === 'pension' ? '연금으로 받으면' : '모두 팔면'} ${fmt(last.takeHome)}원`}
              </span>
            </div>
          ))
        ) : (
          <p>비교 결과를 계산하고 있습니다.</p>
        )}
      </div>
      {ends && (
        <details>
          <summary>
            연도별 평가액 표
            <ChevronDown size={16} />
          </summary>
          <div className="table">
            <table>
              <thead>
                <tr>
                  <th>시점</th>
                  <th>원금</th>
                  {ends.map((s) => (
                    <th key={s.id}>{s.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: years }, (_, i) => (i + 1) * 12).map(
                  (m) => (
                    <tr key={m}>
                      <td>{m / 12}년</td>
                      <td>
                        {short(
                          usd ? ends[1].rows[m].usdPaid : ends[1].rows[m].paid,
                          usd,
                        )}
                      </td>
                      {ends.map((s) => (
                        <td key={s.id}>{short(value(s.rows[m]), usd)}</td>
                      ))}
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
        </details>
      )}
      <p>
        확률이나 전망이 아닙니다. 매년 같은 수익률이 이어진다고 가정해 중간의 큰
        하락은 나타나지 않으며, 실제 결과는 비관보다 낮을 수도 있습니다.
      </p>
    </section>
  )
}
