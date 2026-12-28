import { useMemo, useState, type ReactNode } from 'react'
import {
  ChevronDown,
  ChevronRight,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react'
import type { LifeEvent } from './life'
import { pensionEvent } from './links'
import { policy } from './tax'
import {
  example,
  lateStarts,
  lowTaxLimit,
  lowTaxPayout,
  pensionCases,
  pensionIssue,
  pensionPolicy,
  runPension,
  type Pension,
} from './pension'
import { AccountTabs } from './AccountTabs'
import { PensionChart } from './PensionChart'
import { shortWon } from './AgeChart'
import { PensionStarts } from './PensionStarts'
import { RateGuide } from './RateGuide'
import { fmt } from './demo'
import './accounts.css'
import './pension.css'

type NumberKey =
  | 'age'
  | 'initial'
  | 'monthly'
  | 'years'
  | 'growth'
  | 'start'
  | 'payout'
  | 'payoutGrowth'
export type PensionCarry = Pick<Pension, 'initial' | 'monthly' | 'years'> & {
  growth: number | null
  names: string
}
const money = (n: number) => fmt(n) + '원'
const monthly = (n: number) => money(Math.round(n / 12))
const percent = (perMille: number) => perMille / 10 + '%'

export function beginPension(carry: PensionCarry): Pension {
  const { initial, monthly, years, growth } = carry
  return {
    ...example,
    initial,
    monthly,
    years,
    growth: growth ?? example.growth,
    start: Math.max(55, example.age + years),
  }
}

export function PensionView({
  bar,
  p,
  set,
  reset,
  carry,
  join,
  go,
}: {
  bar: ReactNode
  p: Pension
  set: (p: Pension) => void
  reset: () => void
  carry: PensionCarry | null
  /** Hands the pension to the life timeline, or null when it is full. */
  join: ((event: Omit<LifeEvent, 'id'>) => void) | null
  go: (hash: string) => void
}) {
  const [editing, expand] = useState(
    () => window.matchMedia('(min-width: 901px)').matches,
  )
  const update = (change: Partial<Pension>) => set({ ...p, ...change })
  const issue = pensionIssue(p)
  const view = useMemo(
    () =>
      pensionIssue(p)
        ? null
        : {
            r: runPension(p),
            cases: pensionCases(p),
            longer: lowTaxPayout(p),
            late: lateStarts(p),
          },
    [p],
  )
  const number = (key: NumberKey, label: string, unit: string) => (
    <label>
      {label}
      <span className="number">
        <input
          type="number"
          aria-label={label}
          step={unit === '%' ? 'any' : 1}
          inputMode={unit === '%' ? 'text' : 'numeric'}
          value={Number.isFinite(p[key]) ? p[key] : ''}
          onChange={(e) => update({ [key]: e.target.valueAsNumber })}
        />
        {unit}
      </span>
    </label>
  )
  return (
    <main id="main" className="accountView pensionView">
      <AccountTabs current="#pension" go={go} />
      <div className="accountTitle">
        <h1>연금저축 적립</h1>
        <p>
          매달 넣고, 세액공제를 받고, 55세가 지나 연금으로 받을 때까지 한 번에
          계산합니다.
        </p>
        <span>{policy.year}년 세법 · 직접 정한 수익률</span>
      </div>
      {carry && (
        <div className="periodNotice pensionCarry" role="status">
          투자 조건의 금액과 기간
          {carry.growth !== null && ', 수익률'}을 가져왔습니다. {carry.names}{' '}
          같은 미국 상장 종목은 연금저축에서 직접 살 수 없어, 비슷한 지수를
          따르는 국내 상장 ETF를 산다고 가정합니다.
        </div>
      )}
      {bar}
      <div className="accountLayout">
        <details
          className="accountInputs surface"
          open={editing}
          onToggle={(e) => expand(e.currentTarget.open)}
        >
          <summary>
            <SlidersHorizontal size={17} />
            적립 조건
            <ChevronDown size={17} />
          </summary>
          <div className="accountFields">
            <h2>모으는 동안</h2>
            <div className="accountPair">
              {number('age', '지금 나이', '세')}
              {number('years', '납입 기간', '년')}
            </div>
            <div className="accountPair">
              {number('initial', '처음 넣는 돈', '만원')}
              {number('monthly', '매월 납입', '만원')}
            </div>
            {number('growth', '모으는 동안 연 수익률', '%')}
            <RateGuide dividends={false} pension />
            <label>
              세액공제율
              <select
                value={p.credit}
                onChange={(e) =>
                  update({ credit: e.target.value as Pension['credit'] })
                }
              >
                <option value="low">15% · 총급여 5,500만원 이하</option>
                <option value="high">12% · 총급여 5,500만원 초과</option>
                <option value="none">공제받지 않음</option>
              </select>
            </label>
            {p.credit !== 'none' && (
              <p>
                지방소득세 공제는 법에 2026년 말까지로 정해져 있어 넣지
                않았습니다. 연장되면 {p.credit === 'low' ? '16.5' : '13.2'}%가
                됩니다.
              </p>
            )}
            <label className="accountCheck">
              <input
                type="checkbox"
                checked={p.reinvest && p.credit !== 'none'}
                disabled={p.credit === 'none'}
                onChange={(e) => update({ reinvest: e.target.checked })}
              />
              돌려받은 세금도 다음 해 3월에 다시 넣기
            </label>
            <h2>받는 동안</h2>
            <div className="accountPair">
              {number('start', '받기 시작하는 나이', '세')}
              {number('payout', '받는 기간', '년')}
            </div>
            {number('payoutGrowth', '받는 동안 연 수익률', '%')}
            <p>
              받는 동안에는 주식을 줄이는 경우가 많아 예시를 더 낮게 잡았습니다.
            </p>
            <button onClick={reset}>
              <RotateCcw size={15} />
              예시로 초기화
            </button>
          </div>
        </details>
        <div className="accountResults">
          {issue || !view ? (
            <section className="accountPanel surface">
              <h2>조건을 확인해 주세요</h2>
              <p role="alert">{issue?.text}</p>
              {issue?.fix ? (
                <button onClick={() => update(issue.fix!.change)}>
                  {issue.fix.label}
                </button>
              ) : (
                !editing && (
                  <button onClick={() => expand(true)}>적립 조건 열기</button>
                )
              )}
            </section>
          ) : (
            <Result p={p} {...view} update={update} join={join} />
          )}
          <Basis />
        </div>
      </div>
    </main>
  )
}

function Result({
  p,
  r,
  cases,
  longer,
  late,
  update,
  join,
}: {
  p: Pension
  r: ReturnType<typeof runPension>
  cases: ReturnType<typeof pensionCases>
  longer: number | null
  late: ReturnType<typeof lateStarts>
  update: (change: Partial<Pension>) => void
  join: ((event: Omit<LifeEvent, 'id'>) => void) | null
}) {
  const event = pensionEvent(p, r)
  const first = r.received[0]
  const final = r.received.at(-1)!
  const nets = r.received.map((y) => y.net)
  const [low, high] = [Math.min(...nets), Math.max(...nets)]
  const varies = high - low > high * 0.01
  const rates = [
    ...new Set(r.received.filter((y) => y.taxable).map((y) => y.rate)),
  ]
  const yearly = r.rows[0].refund
  return (
    <>
      <section className="accountPanel surface pensionTop">
        <h2>
          {p.start}세부터 {p.payout}년 동안 매달 받는 돈
        </h2>
        <strong className="pensionMonthly">
          {varies && <small>첫해 </small>}
          {monthly(first.net)}
        </strong>
        <p>
          연금소득세를 뺀 금액입니다.{' '}
          {varies &&
            `해마다 세금과 한도가 달라 월 ${monthly(low)}에서 ${monthly(high)} 사이이며, 마지막 해는 월 ${monthly(final.net)}입니다. `}
          지금 물가가 아니라 그때의 금액입니다.
        </p>
        <dl className="pensionFlow">
          <div>
            <dt>내가 낸 돈</dt>
            <dd>{money(r.paid)}</dd>
            <small>
              {p.initial > 0 && `처음 ${fmt(p.initial)}만원, `}
              {p.monthly > 0 && `매월 ${fmt(p.monthly)}만원씩 `}
              {p.years}년
            </small>
          </div>
          <div>
            <dt>{p.start}세에 모인 돈</dt>
            <dd>{money(r.atStart)}</dd>
            <small>
              연 {p.growth}%{r.reinvested > 0 && ' · 돌려받은 세금 재납입 포함'}
            </small>
          </div>
          <div>
            <dt>세금 빼고 받는 총액</dt>
            <dd>{money(r.net)}</dd>
            <small>
              받는 동안 연 {p.payoutGrowth}% · 세금 {money(r.tax)}
            </small>
          </div>
        </dl>
      </section>
      <section className="accountPanel surface">
        <h2>나이별 잔액</h2>
        <PensionChart p={p} r={r} />
      </section>
      {event && (
        <section className="pensionPrompt surface fireNext">
          <span>
            {p.start}세부터 {p.payout}년 동안 월 {varies && '평균 '}
            {fmt(event.amount)}만원을 받는 것으로 인생 타임라인에 넣어, 다른
            투자금이 얼마나 오래 가는지 볼 수 있습니다.
            {!join &&
              ' 타임라인의 사건이 가득 찼습니다. 하나를 지우면 넣을 수 있습니다.'}
          </span>
          <button disabled={!join} onClick={() => join?.(event)}>
            인생 타임라인에 넣기
            <ChevronRight size={16} />
          </button>
        </section>
      )}
      <PensionStarts p={p} r={r} late={late} />
      <section className="accountPanel surface">
        <h2>세금은 언제, 얼마나</h2>
        <dl className="conversionList">
          <div>
            <dt>
              낼 때 돌려받는 세금
              <small>
                {p.credit === 'none'
                  ? '공제를 받지 않는 조건입니다'
                  : `첫해 ${money(yearly)} · 한 해 600만원까지 공제`}
              </small>
            </dt>
            <dd>{money(r.refunds)}</dd>
          </div>
          <div>
            <dt>
              모으는 동안
              <small>계좌 안에서 사고팔 때 바로 내는 세금</small>
            </dt>
            <dd>0원</dd>
          </div>
          <div>
            <dt>
              받을 때 내는 세금
              <small>
                {rates.length
                  ? `과세 대상의 ${rates.map(percent).join(' → ')}`
                  : '과세 대상 없음'}
              </small>
            </dt>
            <dd>{money(r.tax)}</dd>
          </div>
        </dl>
        <p>
          {p.reinvest && r.reinvested > 0
            ? `돌려받은 세금 중 ${money(r.reinvested)}을 다시 넣었습니다. 납입이 끝난 뒤 받는 마지막 공제액과 한도를 넘는 금액은 넣지 않습니다.`
            : p.credit !== 'none' &&
              '돌려받는 세금은 계좌 밖으로 들어오므로 위 잔액과 연금에 더하지 않았습니다.'}{' '}
          {p.credit !== 'none' &&
            '그해 낼 소득세가 공제액보다 적으면 돌려받는 돈도 줄어듭니다.'}
        </p>
        {r.over > 0 && (
          <div className="accountDiff pensionOver" role="status">
            <b>
              연금이 연 {fmt(lowTaxLimit / 10000)}만원을 넘는 해가 {r.over}번
              있습니다.
            </b>
            <p>
              이런 해는 전액에 16.5%를 매기는 방식으로 계산했습니다. 다른 소득이
              적다면 종합과세를 골라 세금을 줄일 수 있어, 실제로는 이보다 적게
              낼 수 있습니다.
            </p>
            {longer ? (
              <button onClick={() => update({ payout: longer })}>
                {longer}년에 나눠 받아 낮은 세율로 보기
              </button>
            ) : (
              <p>
                {Math.max(p.start + p.payout, Math.min(100, p.start + 40))}
                세까지 나눠 받아도 매년 1,500만원 아래로 내려가지 않습니다.
              </p>
            )}
          </div>
        )}
        {r.capped > 0 && (
          <p>
            처음 {r.capped}년은 한 해에 연금으로 받을 수 있는 한도까지만 받고,
            남은 돈은 뒤로 넘겨 받습니다.
          </p>
        )}
      </section>
      <section className="accountPanel surface">
        <h2>수익률이 달라지면</h2>
        <p>
          모으는 동안과 받는 동안의 수익률을 함께 2%p씩 낮추고 높였습니다.
          확률이나 전망이 아닙니다.
        </p>
        <div className="pensionCases">
          {cases.map((c) => (
            <div key={c.name}>
              <h3>{c.name}</h3>
              <small>
                연 {c.plan.growth}% → {c.plan.payoutGrowth}%
              </small>
              <b>
                <small>첫해 월</small> {monthly(c.result.received[0].net)}
              </b>
              <span>
                {p.start}세에 {shortWon(c.result.atStart)}원
              </span>
            </div>
          ))}
        </div>
        <details className="pensionYears">
          <summary>
            해마다 내고 받는 돈
            <ChevronDown size={16} />
          </summary>
          <div className="table">
            <table>
              <thead>
                <tr>
                  <th>나이</th>
                  <th>넣은 돈</th>
                  <th>받은 돈(세후)</th>
                  <th>세금</th>
                  <th>연말 잔액</th>
                </tr>
              </thead>
              <tbody>
                {r.rows.map((y) => (
                  <tr key={y.age}>
                    <td>{y.age}세</td>
                    <td>
                      {y.paidIn ? shortWon(y.paidIn + y.reinvested) : '—'}
                    </td>
                    <td>{y.net ? shortWon(y.net) : '—'}</td>
                    <td>
                      {y.refund
                        ? '환급 ' + shortWon(y.refund)
                        : y.tax
                          ? shortWon(y.tax)
                          : '—'}
                    </td>
                    <td>{shortWon(y.closing)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>
    </>
  )
}

function Basis() {
  return (
    <details className="surface accountNotes">
      <summary>
        계산 가정과 공식 근거
        <ChevronDown size={16} />
      </summary>
      <div>
        <p>
          {pensionPolicy} · {policy.reviewed} 확인. {policy.year}년 제도가
          끝까지 그대로라고 가정합니다. 수십 년 사이 세법은 바뀔 수 있습니다.
        </p>
        <h3>납입과 세액공제</h3>
        <p>
          지금 1월 1일에 새로 만든 연금저축펀드 하나를 가정합니다. 매월 말에
          넣고 수익률은 매달 복리로 반영합니다. 한 해 납입은 1,800만원, 공제
          대상은 600만원까지입니다. 급여 구간은 전 기간 같다고 봅니다. IRP, ISA
          만기 이전, 퇴직금은 포함하지 않습니다.
        </p>
        <p>
          공제율 15%와 12%는 소득세 공제입니다. 2026년까지는 지방소득세 공제
          1.5%와 1.2%가 더 있었지만, 법에 2026년 12월 31일까지로 정해져 있고
          확인한 날까지 연장이 공포되지 않아 넣지 않았습니다.
        </p>
        <h3>연금 받기</h3>
        <p>
          만 55세와 가입 5년을 모두 채운 해를 1년 차로 셉니다. 10년 차까지는 한
          해에 1월 1일 잔액 ÷ (11 − 연차) × 120%까지만 연금으로 받습니다. 매월
          초 같은 금액을 받아 정한 기간에 잔액을 모두 쓰는 것으로 계산하며,
          한도에 걸리면 다음 해로 넘깁니다.
        </p>
        <h3>받을 때 세금</h3>
        <p>
          공제받지 않은 원금이 먼저 나오고 세금이 없습니다. 공제받은 원금과
          수익에는 70세 전 5.5%, 70대 4.4%, 80세부터 3.3%를 적용합니다. 이
          금액이 한 해 1,500만원을 넘으면 종합과세나 16.5% 분리과세를 골라
          신고하는데, 다른 소득을 알 수 없어 16.5%로 계산합니다. 국민연금은 이
          1,500만원에 들어가지 않습니다. 종신연금 세율과 건강보험료는 반영하지
          않습니다.
        </p>
        <h3>상품과 비용</h3>
        <p>
          국내 상장 해외주식형 ETF를 소수점까지 산다고 가정합니다. 보수, 환율,
          추적 오차, 분배금의 외국납부세액은 따로 빼지 않으니 이를 고려해
          수익률을 정하세요. 매년 같은 수익률이 이어진다고 보므로 중간의 큰
          하락은 나타나지 않습니다.
        </p>
        <div className="accountSources">
          <a href="https://www.law.go.kr/법령/소득세법/제59조의3">세액공제</a>
          <a href="https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=1016104259">
            납입·수령 한도
          </a>
          <a href="https://www.law.go.kr/법령/소득세법/제129조">
            연금소득 세율
          </a>
          <a href="https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=7885&mi=6605">
            인출 순서
          </a>
          <a href="https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=7888&mi=6605">
            1,500만원 기준
          </a>
        </div>
      </div>
    </details>
  )
}
