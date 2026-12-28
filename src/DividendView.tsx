import { useMemo, type ReactNode } from 'react'
import { AgeChart, type AgePoint } from './AgeChart'
import { cell, dateOf, money, said, span, yearly } from './compare'
import { fmt } from './demo'
import {
  amounts,
  dividendCases,
  dividendIssue,
  dividendPolicy,
  limitNet,
  longest,
  overLimit,
  runDividend,
  taxOf,
  ways,
  type Dividend,
  type DividendResult,
} from './dividend'
import { Field } from './Field'
import { PlanPage, useAnswer } from './PlanPage'
import { policy } from './tax'
import { WayList } from './WayList'

const percent = (place: Dividend['place']) =>
  Number((100 * taxOf[place]).toFixed(1))
/** Health insurance counts interest and dividends above this much a year. */
const healthLimit = 10_000_000

export function DividendView({
  bar,
  p,
  set,
  reset,
  go,
}: {
  bar: ReactNode
  p: Dividend
  set: (p: Dividend) => void
  reset: () => void
  go: (hash: string) => void
}) {
  const issue = dividendIssue(p)
  const view = useMemo(
    () =>
      dividendIssue(p)
        ? null
        : {
            r: runDividend(p),
            list: ways(p),
            table: amounts(p),
            cases: dividendCases(p),
          },
    [p],
  )
  const field = (
    key: Exclude<keyof Dividend, 'place'>,
    name: string,
    unit: string,
  ) => (
    <Field
      name={name}
      unit={unit}
      value={p[key]}
      update={(n) => set({ ...p, [key]: n })}
    />
  )
  return (
    <PlanPage
      current="#dividend"
      go={go}
      title="월 배당 목표"
      lead="매달 받고 싶은 배당을 넣으면, 세금을 떼고 그만큼 받는 데 필요한 돈과 받기 시작하는 때를 계산합니다."
      bar={bar}
      reset={reset}
      issue={issue}
      basis={<Basis />}
      fields={
        <>
          <h2>목표</h2>
          {field('goal', '받고 싶은 월 배당', '만원')}
          <p>세금을 떼고 받는 금액입니다.</p>
          <label>
            배당을 받는 ETF
            <select
              value={p.place}
              onChange={(e) =>
                set({ ...p, place: e.target.value as Dividend['place'] })
              }
            >
              <option value="us">미국 상장 (세금 15%)</option>
              <option value="kr">국내 상장 해외 ETF (15.4%)</option>
            </select>
          </label>
          <h2>모으기</h2>
          <div className="accountPair">
            {field('value', '모아 둔 투자금', '만원')}
            {field('monthly', '매월 투자', '만원')}
          </div>
          {field('raise', '매년 늘리기', '%')}
          <h2>배당 가정</h2>
          {field('rate', '지금 배당률', '%')}
          <div className="accountPair">
            {field('growth', '배당 성장률', '%')}
            {field('price', '주가 상승률', '%')}
          </div>
          <p>
            배당률은 지금 주가로 나눈 한 해 배당이며 세금을 떼기 전 값입니다.
            배당 성장률은 한 주당 배당이 해마다 늘어나는 비율입니다. 운용사
            홈페이지의 최근 1년 배당률을 참고해 직접 정하세요.
          </p>
        </>
      }
    >
      {view && (
        <Result p={p} {...view} update={(monthly) => set({ ...p, monthly })} />
      )}
    </PlanPage>
  )
}

function Result({
  p,
  r,
  list,
  table,
  cases,
  update,
}: {
  p: Dividend
  r: DividendResult
  list: ReturnType<typeof ways>
  table: ReturnType<typeof amounts>
  cases: ReturnType<typeof dividendCases>
  update: (monthly: number) => void
}) {
  const { months, limitAt } = r
  const goal = said(p.goal)
  const over = overLimit(p)
  const grown = r.value - r.paid
  const drift = Math.abs(r.yield - p.rate) >= 0.05
  const [top, show] = useAnswer()
  const apply = (monthly: number) => () => {
    update(monthly)
    show()
  }
  const later = r.path.at(-1)!
  return (
    <>
      <section
        ref={top}
        tabIndex={-1}
        className="accountPanel surface pensionTop fireTop"
      >
        <h2>
          {months === null
            ? `${longest}년 동안 계산한 결과`
            : `매달 ${goal}을 배당으로 받는 때`}
        </h2>
        <strong className="pensionMonthly">
          {over && !!months && <small>빨라야 </small>}
          {months === null
            ? '아직 닿지 않습니다'
            : months === 0
              ? '지금 바로'
              : dateOf(months)}
        </strong>
        <p>
          {months === null
            ? '이 조건으로는 목표 배당에 닿지 못합니다. 아래에서 매달 얼마가 필요한지 확인해 보세요.'
            : months === 0
              ? '모아 둔 투자금만으로 이미 목표 배당을 받을 수 있습니다.'
              : `지금부터 ${span(months)} 뒤입니다. 그때까지 받은 배당은 세금을 떼고 모두 다시 투자합니다.`}
          {months !== null &&
            drift &&
            ` 배당과 주가가 다른 속도로 움직여 배당률은 ${p.rate}%에서 ${Number(r.yield.toFixed(2))}%로 바뀝니다.`}
        </p>
        <dl className="pensionFlow">
          <div>
            <dt>필요한 투자금</dt>
            <dd>{money(r.need)}</dd>
            <small>
              {over && '적어도 · '}배당률 {Number(r.yield.toFixed(2))}% · 세금{' '}
              {percent(p.place)}%
            </small>
          </div>
          <div>
            <dt>넣은 돈</dt>
            <dd>{money(r.paid)}</dd>
            <small>모아 둔 {fmt(p.value)}만원 포함</small>
          </div>
          <div>
            <dt>{grown < -0.5 ? '줄어든 돈' : '불어난 돈'}</dt>
            <dd>{money(Math.abs(grown))}</dd>
            <small>다시 투자한 배당 {money(r.reinvested)} 포함</small>
          </div>
        </dl>
      </section>
      {over && (
        <div className="accountDiff fireEmpty dividendOver" role="status">
          <p>
            <b>실제로 받는 돈은 이보다 적을 수 있습니다.</b> 이 목표의 세전
            배당은 한 해 {money(r.gross)}입니다. 이자와 배당이 한 해 2,000만원을
            넘으면 다른 소득과 합쳐 세금을 매기므로 내 소득에 따라 세금이 더
            나올 수 있습니다. 여기서는 받을 때 떼는 {percent(p.place)}%만
            뺐습니다. 한 달로 치면 세금을 떼고 {money(limitNet(p.place))}까지는
            이 한도를 넘지 않습니다.
          </p>
        </div>
      )}
      <section className="accountPanel surface">
        <h2>지금 바로 받으려면</h2>
        <p className="pensionGap">
          오늘{' '}
          <b>
            {over && '적어도 '}
            {money(r.needNow)}
          </b>
          이 있으면 매달 {goal}을 받습니다.
        </p>
        <p>
          한 해 세전 배당 {money(r.gross)}에서 세금 {money(r.tax)}을 뺀
          금액입니다. 같은 배당률이면 1억원으로는 매달{' '}
          {money((1e8 * p.rate * (1 - taxOf[p.place])) / 1200)}을 받습니다.
        </p>
      </section>
      <section className="accountPanel surface">
        <h2>해마다 받는 월 배당</h2>
        <DividendChart p={p} r={r} />
        {months !== null && (
          <p>
            {goal}에 닿은 뒤에는 더 넣지 않고 배당을 모두 쓴다고 봅니다. 배당이
            해마다 {p.growth}%씩{' '}
            {p.growth < 0 ? '줄어' : p.growth > 0 ? '늘어' : '바뀌어'} 10년
            뒤에는 매달 {money(later)}입니다.
            {!over &&
              limitAt !== null &&
              ` ${span(limitAt)} 뒤부터는 한 해 세전 배당이 2,000만원을 넘어 세금이 더 나올 수 있습니다.`}
          </p>
        )}
      </section>
      {months !== 0 && list.length > 0 && (
        <section className="accountPanel surface">
          <h2>
            {months === null
              ? '무엇을 바꾸면 닿을까'
              : '얼마나 앞당길 수 있을까'}
          </h2>
          <p>월 투자금만 바꾼 결과입니다.</p>
          <WayList
            rows={list.map((w) => {
              const gap =
                months === null || w.months === null ? null : months - w.months
              return {
                name: w.name,
                lead: w.found
                  ? `매달 ${fmt(w.monthly)}만원`
                  : w.months === null
                    ? '아직 닿지 않습니다'
                    : gap === null
                      ? `${span(w.months)} 뒤에 닿습니다`
                      : gap
                        ? `${span(gap)} 빨라집니다`
                        : '닿는 달은 같습니다',
                note: w.months === null ? undefined : dateOf(w.months),
                apply: apply(w.monthly),
              }
            })}
          />
          {p.raise > 0 && (
            <p>바꾼 투자금도 해마다 {p.raise}%씩 늘린다고 봅니다.</p>
          )}
        </section>
      )}
      <section className="accountPanel surface">
        <h2>월 배당별로 필요한 돈</h2>
        <div className="table folioTable">
          <table>
            <thead>
              <tr>
                <th scope="col">월 배당</th>
                <th scope="col">오늘 필요한 돈</th>
                <th scope="col">내 계획으로 받는 때</th>
              </tr>
            </thead>
            <tbody>
              {table.map((a) => (
                <tr key={a.goal}>
                  <th scope="row">
                    {said(a.goal)}
                    {a.over && ' *'}
                    {a.goal === p.goal && <small> 목표</small>}
                  </th>
                  <td>{cell(a.need)}</td>
                  <td>
                    {a.months === null
                      ? '닿지 않음'
                      : a.months === 0
                        ? '지금'
                        : dateOf(a.months)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          오늘 필요한 돈의 단위는 원입니다.
          {table.some((a) => a.over) &&
            ' * 한 해 세전 배당이 2,000만원을 넘어 세금이 더 나올 수 있습니다. 실제로는 돈이 더 필요하고 때도 늦어질 수 있습니다.'}
        </p>
      </section>
      <section className="accountPanel surface">
        <h2>수익률이 달라지면</h2>
        <p>
          배당 성장률과 주가 상승률을 함께 2%p씩 낮추고 높였습니다. 확률이나
          전망이 아닙니다.
        </p>
        <div className="pensionCases">
          {cases.map((c) => (
            <div key={c.name}>
              <h3>{c.name}</h3>
              <small>
                배당 {c.plan.growth}% · 주가 {c.plan.price}%
              </small>
              <b>
                {c.months === null
                  ? '닿지 않음'
                  : c.months === 0
                    ? '지금 바로'
                    : dateOf(c.months)}
              </b>
              <span>{!!c.months && `${span(c.months)} 뒤`}</span>
            </div>
          ))}
        </div>
      </section>
      <section className="accountPanel surface">
        <h2>배당으로 살기 전에 알아둘 점</h2>
        <dl className="conversionList splitWhen">
          <div>
            <dt>
              배당은 약속된 돈이 아닙니다
              <small>
                회사 이익이 줄면 배당도 줄거나 끊깁니다. 배당률이 아주 높은
                상품은 주가나 배당이 오래 줄어든 경우도 있으니, 배당 성장률과
                주가 상승률을 낮춰서도 계산해 보세요.
              </small>
            </dt>
          </div>
          <div>
            <dt>
              한 해 1,000만원을 넘으면 건강보험료를 확인하세요
              <small>
                지역가입자는 이자와 배당이 한 해 1,000만원을 넘으면 전액이
                보험료 계산에 들어갑니다. 직장인은 월급 말고 버는 돈이
                2,000만원을 넘을 때 더 냅니다. 피부양자는 소득이 2,000만원을
                넘으면 자격을 잃습니다.{' '}
                {r.gross > healthLimit
                  ? `이 목표의 세전 배당은 한 해 ${money(r.gross)}이라 1,000만원을 넘습니다. 보험료는 위 금액에서 빼지 않았습니다.`
                  : `이 목표의 세전 배당은 한 해 ${money(r.gross)}입니다.`}
              </small>
            </dt>
          </div>
          <div>
            <dt>
              2,000만원은 다른 이자와 배당까지 합친 금액입니다
              <small>
                예금 이자나 다른 주식의 배당이 있으면 한도에 더 빨리 닿습니다.
                넘은 해에는 이듬해 5월에 종합소득세를 신고해야 합니다.
              </small>
            </dt>
          </div>
        </dl>
      </section>
    </>
  )
}

function DividendChart({ p, r }: { p: Dividend; r: DividendResult }) {
  const last = r.path.length - 1
  const seam = r.months ?? last
  const months = yearly(last, seam)
  const points = months.map((m): AgePoint => ({
    at: m / 12,
    label: m ? `${span(m)} 뒤` : '지금',
    value: r.path[m],
    dash: 10_000 * p.goal,
  }))
  return (
    <AgeChart
      points={points}
      seam={months.indexOf(seam)}
      mark={r.months === null ? '' : `매달 ${said(p.goal)}`}
      label="해마다 받는 월 배당과 목표"
      names={{ value: '월 배당', line: '세금 뗀 월 배당', dash: '목표' }}
      whole
      tick={(at) => (at ? `${at}년 뒤` : '지금')}
    />
  )
}

function Basis() {
  return (
    <>
      <p>
        {dividendPolicy} · 2026-12-26 확인. {policy.year}년 세법이 끝까지
        그대로라고 가정합니다. 종목이나 배당률을 권하지 않으며, 처음 값은 다른
        화면처럼 배당을 포함해 연 7%가 되도록 맞춘 예시입니다.
      </p>
      <h3>필요한 투자금</h3>
      <p>
        목표 월 배당에 12를 곱하고 세금을 떼기 전 금액으로 바꾼 뒤 그때의
        배당률로 나눕니다. 배당률은 배당 성장률이 주가 상승률보다 높으면 오르고,
        낮으면 내립니다.
      </p>
      <h3>모으기</h3>
      <p>
        한 해 배당을 열두 달에 똑같이 나눠 받는다고 봅니다. 분기마다 주는
        ETF라면 석 달 치를 한 번에 받습니다. 매달 그달 주가로 배당을 계산해
        세금을 떼고 다시 투자한 다음, 월말에 새 돈을 넣습니다. 다음 배당이
        목표와 같거나 커지는 첫 달을 받는 때로 보고, 60년까지 계산합니다.
      </p>
      <h3>세금</h3>
      <p>
        일반계좌로 봅니다. 미국 상장 ETF의 배당은 미국에서 15%를 떼고 국내에서
        더 떼지 않습니다. 국내 상장 해외 ETF의 분배금은 전액이 과세된다고 보고
        15.4%를 뗍니다. 이자와 배당이 한 해 2,000만원을 넘어 종합과세되는 경우와
        건강보험료는 계산하지 않습니다.
      </p>
      <h3>계산하지 않는 것</h3>
      <p>
        배당만 쓰고 주식은 팔지 않으므로 양도소득세가 없습니다. 보수, 수수료,
        환율 변화는 반영하지 않습니다.
      </p>
      <div className="accountSources">
        <a href="https://www.law.go.kr/법령/소득세법/제14조">
          금융소득 2,000만원
        </a>
        <a href="https://www.law.go.kr/법령/소득세법/제129조">원천징수 세율</a>
        <a href="https://www.law.go.kr/법령/국민건강보험법시행령/제41조">
          보수 외 소득
        </a>
        <a href="https://www.law.go.kr/법령/국민건강보험법시행규칙/제44조">
          건강보험 소득 산정
        </a>
      </div>
    </>
  )
}
