import type { LateStart, Pension, PensionResult } from './pension'
import { shortWon } from './PensionChart'
import { fmt } from './demo'

const money = (n: number) => fmt(n) + '원'
const putIn = (r: PensionResult) => r.paid + r.reinvested

/** What waiting costs: the same plan opened now and a few years later. */
export function PensionStarts({
  p,
  r,
  late,
}: {
  p: Pension
  r: PensionResult
  late: LateStart[]
}) {
  const last = late.at(-1)
  if (!last)
    return (
      <section className="accountPanel surface pensionStarts">
        <h2>일찍 시작하면 얼마나 달라질까</h2>
        <p>
          납입 기간이 너무 짧거나, 늦게 시작하면 {p.start}세까지 가입 5년을
          채우지 못해 비교하지 않습니다.
        </p>
      </section>
    )
  const rows = [
    { name: '지금', age: p.age, r },
    ...late.map((l) => ({
      name: `${l.delay}년 뒤`,
      age: l.plan.age,
      r: l.result,
    })),
  ]
  const peak = Math.max(...rows.map((row) => row.r.atStart))
  const extra = putIn(r) - putIn(last.result)
  const gap = Math.round(r.atStart) - Math.round(last.result.atStart)
  return (
    <section className="accountPanel surface pensionStarts">
      <h2>일찍 시작하면 얼마나 달라질까</h2>
      <p className="pensionGap">
        지금 시작하면 {last.delay}년 뒤에 시작할 때보다{' '}
        {extra > 0 ? `${money(extra)}을 더 넣고, ` : '같은 돈을 넣고, '}
        {p.start}세에{' '}
        <b>
          {money(Math.abs(gap))}을 {gap < 0 ? '덜' : '더'} 모읍니다.
        </b>
      </p>
      <ul>
        {rows.map((row) => {
          const value = row.r.atStart
          const own = putIn(row.r)
          const grown = value - own
          return (
            <li key={row.age}>
              <h3>
                {row.name} <small>{row.age}세 시작</small>
              </h3>
              <b>{money(value)}</b>
              <div className="pensionBar" aria-hidden="true">
                <i
                  style={{ width: (Math.min(own, value) / peak) * 100 + '%' }}
                />
                {grown > 0 && (
                  <i style={{ width: (grown / peak) * 100 + '%' }} />
                )}
              </div>
              <span>
                <span className="pensionOwn">넣은 돈 {shortWon(own)}원</span>
                <span className="pensionGrown">
                  {grown < -0.5 ? '줄어든 돈' : '불어난 돈'}{' '}
                  {shortWon(Math.abs(grown))}원
                </span>
              </span>
              <span className="pensionFirst">
                첫해 세후 월 {money(row.r.received[0].net / 12)}
              </span>
            </li>
          )
        })}
      </ul>
      {gap > 0 && (
        <p>
          늦게 시작해 같은 돈을 모으려면{' '}
          {late.map((l) => (
            <span key={l.delay}>
              {l.plan.age}세부터는{' '}
              {l.catchUp === null ? (
                '한 해 납입 한도 1,800만원 안에서 매월 같은 금액으로 따라잡을 수 없습니다. '
              ) : (
                <>
                  <b>매월 {fmt(l.catchUp)}만원</b>이 필요합니다.{' '}
                </>
              )}
            </span>
          ))}
        </p>
      )}
      <p>
        {p.initial > 0 && '처음 넣는 돈과 '}매월 납입, 납입을 마치는 나이(
        {p.age + p.years}세), 수익률은 모두 같다고 봅니다.{' '}
        {p.growth > 0
          ? '실제 수익률이 낮으면 차이도 줄어듭니다.'
          : '이 수익률에서는 일찍 시작해도 돈이 불어나지 않습니다.'}
      </p>
    </section>
  )
}
