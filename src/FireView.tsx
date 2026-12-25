import { useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ChevronDown,
  ChevronRight,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react'
import {
  example,
  fireCases,
  fireIssue,
  lastAge,
  lastingRate,
  levers,
  runFire,
  type Fire,
  type FireResult,
} from './fire'
import type { Life } from './life'
import { AccountTabs } from './AccountTabs'
import { AgeChart, shortWon, type AgePoint } from './AgeChart'
import { RateGuide } from './RateGuide'
import { fmt } from './demo'
import './accounts.css'
import './pension.css'
import './fire.css'

export type FireCarry = Pick<Fire, 'initial' | 'monthly'> & {
  growth: number | null
}
const money = (n: number) => fmt(n) + '원'

/** Years and months, leaving out a zero part. */
function span(months: number) {
  const [years, rest] = [Math.floor(months / 12), months % 12]
  return (
    [years && `${years}년`, rest && `${rest}개월`].filter(Boolean).join(' ') ||
    '0개월'
  )
}
function dateOf(months: number) {
  const now = new Date()
  const d = new Date(now.getFullYear(), now.getMonth() + months, 1)
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월`
}
const ageAt = (p: Fire, months: number) => p.age + Math.floor(months / 12)

export function beginFire(carry: FireCarry): Fire {
  return { ...example, ...carry, growth: carry.growth ?? example.growth }
}

export function FireView({
  bar,
  p,
  set,
  reset,
  note,
  go,
  plan,
}: {
  bar: ReactNode
  p: Fire
  set: (p: Fire) => void
  reset: () => void
  note?: string
  go: (hash: string) => void
  plan: (p: Life) => void
}) {
  const [editing, expand] = useState(
    () => window.matchMedia('(min-width: 901px)').matches,
  )
  const update = (change: Partial<Fire>) => set({ ...p, ...change })
  const issue = fireIssue(p)
  const view = useMemo(
    () =>
      fireIssue(p)
        ? null
        : {
            r: runFire(p),
            cases: fireCases(p),
            ways: levers(p),
            lasting: lastingRate(p),
          },
    [p],
  )
  const number = (key: keyof Fire, label: string, unit: string) => (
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
      <AccountTabs current="#fire" go={go} />
      <div className="accountTitle">
        <h1>경제적 자유 달성일</h1>
        <p>
          일하지 않아도 투자금에서 생활비를 꺼내 쓸 수 있는 날을 계산합니다.
        </p>
        <span>2026년 세법 · 직접 정한 수익률</span>
      </div>
      {note && (
        <div className="periodNotice" role="status">
          {note}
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
            <SlidersHorizontal size={17} />내 조건
            <ChevronDown size={17} />
          </summary>
          <div className="accountFields">
            <h2>모으는 동안</h2>
            {number('age', '지금 나이', '세')}
            <div className="accountPair">
              {number('initial', '모아 둔 투자금', '만원')}
              {number('monthly', '매월 투자', '만원')}
            </div>
            <div className="accountPair">
              {number('raise', '매년 늘리기', '%')}
              {number('growth', '연 수익률', '%')}
            </div>
            <RateGuide dividends={false} pension />
            <h2>자유로워진 뒤</h2>
            {number('spend', '매달 쓸 돈', '만원')}
            <p>
              세금을 내고 실제로 쓸 돈입니다. 지금 물가가 아니라 그때의 금액으로
              넣으세요.
            </p>
            <div className="accountPair">
              {number('income', '연금 등 월 수입', '만원')}
              {number('incomeAge', '받는 나이', '세')}
            </div>
            <div className="accountPair">
              {number('rate', '연 인출률', '%')}
              {number('after', '이후 연 수익률', '%')}
            </div>
            <p>
              인출률은 목표 자산에서 한 해에 꺼내 쓰는 비율입니다. 낮출수록 더
              모아야 하고, 돈은 더 오래 갑니다.
            </p>
            <button onClick={reset}>
              <RotateCcw size={15} />
              예시로 초기화
            </button>
          </div>
        </details>
        <div className="accountResults">
          {view ? (
            <Result p={p} {...view} update={update} plan={plan} />
          ) : (
            <section className="accountPanel surface">
              <h2>조건을 확인해 주세요</h2>
              <p role="alert">{issue}</p>
              {!editing && (
                <button onClick={() => expand(true)}>내 조건 열기</button>
              )}
            </section>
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
  ways,
  lasting,
  update,
  plan,
}: {
  p: Fire
  r: FireResult
  cases: ReturnType<typeof fireCases>
  ways: ReturnType<typeof levers>
  lasting: number | null
  update: (change: Partial<Fire>) => void
  plan: (p: Life) => void
}) {
  const { months } = r
  const grown = r.value - r.paid
  const top = useRef<HTMLElement>(null)
  // The new date is above the button, so bring it back into view.
  const apply = (change: Partial<Fire>) => {
    update(change)
    top.current!.focus({ preventScroll: true })
    top.current!.scrollIntoView({ block: 'start' })
  }
  return (
    <>
      <section
        ref={top}
        tabIndex={-1}
        className="accountPanel surface pensionTop fireTop"
      >
        <h2>
          {months === null
            ? `${lastAge}세까지 계산한 결과`
            : '경제적 자유를 얻는 때'}
        </h2>
        <strong className="pensionMonthly">
          {months === null
            ? '아직 닿지 않습니다'
            : months === 0
              ? '지금 바로'
              : dateOf(months)}
        </strong>
        <p>
          {months === null
            ? '이 조건으로는 목표 자산에 도달하지 못합니다. 아래에서 필요한 투자금을 확인해 보세요.'
            : months === 0
              ? `이미 목표 자산을 넘었습니다. 지금부터 매달 ${fmt(p.spend)}만원을 쓸 수 있습니다.`
              : `지금부터 ${span(months)} 뒤, ${ageAt(p, months)}세입니다. 그때부터 일을 그만둬도 매달 ${fmt(p.spend)}만원을 쓸 수 있습니다.`}
          {r.emptyAt !== null &&
            ` 다만 이 인출률로는 ${ageAt(p, r.emptyAt)}세에 돈이 바닥납니다.`}
        </p>
        <dl className="pensionFlow">
          <div>
            <dt>목표 자산</dt>
            <dd>{money(r.target)}</dd>
            <small>
              {months === null
                ? `${lastAge}세 기준`
                : `한 해에 ${p.rate}%씩 꺼내 쓰는 기준`}
            </small>
          </div>
          <div>
            <dt>넣은 돈</dt>
            <dd>{money(r.paid)}</dd>
            <small>모아 둔 {fmt(p.initial)}만원 포함</small>
          </div>
          <div>
            <dt>{grown < -0.5 ? '줄어든 돈' : '불어난 돈'}</dt>
            <dd>{money(Math.abs(grown))}</dd>
            <small>연 {p.growth}% · 세금 내기 전</small>
          </div>
        </dl>
      </section>
      <section className="accountPanel surface">
        <h2>나이별 자산</h2>
        <FireChart p={p} r={r} />
        {months !== null && (
          <div
            className={'accountDiff' + (r.emptyAt === null ? '' : ' fireEmpty')}
            role="status"
          >
            {r.emptyAt === null ? (
              <p>
                <b>
                  {lastAge}세에도 {shortWon(r.path.at(-1)!)}원이 남습니다.
                </b>{' '}
                달성한 뒤 연 {p.after}%로 굴리면서 매달 {fmt(p.spend)}만원을 쓴
                결과입니다.
              </p>
            ) : (
              <>
                <p>
                  <b>{ageAt(p, r.emptyAt)}세에 돈이 바닥납니다.</b> 달성한 뒤 연{' '}
                  {p.after}%로 굴리면서 매달 {fmt(p.spend)}만원을 쓴 결과입니다.
                </p>
                {lasting ? (
                  <button onClick={() => apply({ rate: lasting })}>
                    {lastAge}세까지 가는 인출률 {lasting}%로 보기
                  </button>
                ) : (
                  <p>
                    인출률을 낮춰도 {lastAge}세까지 가지 않습니다. 쓸 돈이나
                    수익률을 바꿔 보세요.
                  </p>
                )}
              </>
            )}
          </div>
        )}
      </section>
      {months !== 0 && <Ways p={p} now={months} ways={ways} update={apply} />}
      <Target p={p} r={r} />
      <section className="pensionPrompt surface fireNext">
        <span>
          결혼, 집 마련, 휴직처럼 돈이 드나드는 일을 이 계획에 넣어 볼 수
          있습니다.
        </span>
        <button
          onClick={() => {
            const { rate: _, ...rest } = p
            // Leave work on the first birthday after the target is reached.
            const retire =
              months === null
                ? Math.max(60, p.age)
                : Math.min(lastAge - 1, p.age + Math.ceil(months / 12))
            plan({ ...rest, retire, events: [] })
          }}
        >
          인생 타임라인으로 이어 보기
          <ChevronRight size={16} />
        </button>
      </section>
      <section className="accountPanel surface">
        <h2>수익률이 달라지면</h2>
        <p>
          모으는 동안과 달성한 뒤의 수익률을 함께 2%p씩 낮추고 높였습니다.
          확률이나 전망이 아닙니다.
        </p>
        <div className="pensionCases">
          {cases.map(({ name, plan, result }) => (
            <div key={name}>
              <h3>{name}</h3>
              <small>
                연 {plan.growth}% → {plan.after}%
              </small>
              <b>
                {result.months === null
                  ? '닿지 않음'
                  : result.months === 0
                    ? '지금 바로'
                    : dateOf(result.months)}
              </b>
              <span>
                {result.months !== null &&
                  `${ageAt(p, result.months)}세 달성 · ${
                    result.emptyAt === null
                      ? `${lastAge}세까지 남음`
                      : `${ageAt(p, result.emptyAt)}세에 바닥`
                  }`}
              </span>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}

function FireChart({ p, r }: { p: Fire; r: FireResult }) {
  const last = r.path.length - 1
  const seam = r.months ?? last
  // One point a year, plus the exact months of freedom and of the last won.
  const months = [
    ...new Set([
      ...Array.from({ length: Math.floor(last / 12) + 1 }, (_, i) => 12 * i),
      seam,
      last,
    ]),
  ].sort((a, b) => a - b)
  const points = months.map((m): AgePoint => ({
    at: p.age + m / 12,
    label: `${ageAt(p, m)}세${m % 12 ? ` ${m % 12}개월` : ''}`,
    value: r.path[m],
    dash: r.targets[m],
  }))
  return (
    <AgeChart
      points={points}
      seam={months.indexOf(seam)}
      mark={r.months === null ? '' : `${ageAt(p, seam)}세 경제적 자유`}
      label="나이별 자산과 목표 자산"
      names={{ value: '자산', line: '내 자산', dash: '목표 자산' }}
    />
  )
}

function Ways({
  p,
  now,
  ways,
  update,
}: {
  p: Fire
  now: number | null
  ways: ReturnType<typeof levers>
  update: (change: Partial<Fire>) => void
}) {
  return (
    <section className="accountPanel surface">
      <h2>
        {now === null ? '무엇을 바꾸면 닿을까' : '얼마나 앞당길 수 있을까'}
      </h2>
      <p>한 번에 하나만 바꾼 결과입니다.</p>
      <ul className="fireWays">
        {ways.map((w) => {
          // A deposit found by searching is the answer, so it leads the row.
          const found = w.name.endsWith('려면')
          const gap = now === null || w.months === null ? null : now - w.months
          return (
            <li key={w.name}>
              <h3>{w.name}</h3>
              <span>
                <b>
                  {found
                    ? `매달 ${fmt(w.change.monthly!)}만원`
                    : gap === null
                      ? w.months === null
                        ? '아직 닿지 않습니다'
                        : `${ageAt(p, w.months)}세에 도달`
                      : gap
                        ? `${span(gap)} 빨라집니다`
                        : '달성하는 달은 같습니다'}
                </b>
                {w.months !== null && <small>{dateOf(w.months)}</small>}
              </span>
              <button
                aria-label={`적용: ${w.name}`}
                onClick={() => update(w.change)}
              >
                적용
              </button>
            </li>
          )
        })}
      </ul>
      {p.raise > 0 && <p>바꾼 투자금도 매년 {p.raise}%씩 늘린다고 봅니다.</p>}
    </section>
  )
}

function Target({ p, r }: { p: Fire; r: FireResult }) {
  const { parts } = r
  const rows: [string, string, string][] = [
    ['한 해 쓸 돈', `매달 ${fmt(p.spend)}만원 × 12`, money(parts.spend)],
  ]
  if (parts.income)
    rows.push([
      '연금 등으로 채우는 돈',
      `${p.incomeAge}세부터 매달 ${fmt(p.income)}만원`,
      '−' + money(parts.income),
    ])
  rows.push(
    [
      '팔 때 내는 세금',
      '수익 중 한 해 250만원을 넘는 금액의 22%',
      '+' + money(parts.tax),
    ],
    ['한 해에 꺼낼 돈', '세금까지 포함한 금액', money(parts.yearly)],
    [
      `꺼낼 돈 ÷ ${p.rate}%`,
      '이만큼 있으면 정한 인출률로 충당합니다',
      money((parts.yearly * 100) / p.rate),
    ],
  )
  if (parts.bridge)
    rows.push([
      `${p.incomeAge}세 전까지 더 쓸 돈`,
      '연금이 나오기 전에 모자라는 금액',
      '+' + money(parts.bridge),
    ])
  return (
    <section className="accountPanel surface">
      <h2>목표 자산은 이렇게 정했습니다</h2>
      <dl className="conversionList">
        {rows.map(([name, note, value]) => (
          <div key={name}>
            <dt>
              {name}
              <small>{note}</small>
            </dt>
            <dd>{value}</dd>
          </div>
        ))}
        <div className="fireTotal">
          <dt>목표 자산</dt>
          <dd>{money(r.target)}</dd>
        </div>
      </dl>
      {parts.ignored && (
        <p>
          {p.incomeAge}세까지 기간이 길어, 연금 없이도 생활비를 댈 수 있는
          금액을 목표로 잡았습니다.
        </p>
      )}
    </section>
  )
}

function Basis() {
  return (
    <details className="surface accountNotes">
      <summary>
        계산 가정과 근거
        <ChevronDown size={16} />
      </summary>
      <div>
        <p>
          KR-FIRE-2026.1 · 2026-12-23 확인. 2026년 세법이 끝까지 그대로라고
          가정합니다. 매년 같은 수익률이 이어진다고 보므로 중간의 큰 하락은
          나타나지 않습니다. 달성 직후 크게 하락하면 돈이 더 빨리 바닥날 수
          있습니다.
        </p>
        <h3>모으기</h3>
        <p>
          이번 달 말부터 매달 넣고 수익률은 매달 복리로 반영합니다. 12개월마다
          월 투자금을 정한 비율만큼 늘립니다. 자산이 그달의 목표 자산과 같거나
          커지는 첫 달을 달성일로 봅니다. 나이는 오늘이 생일이라고 보고 셉니다.
        </p>
        <h3>목표 자산</h3>
        <p>
          한 해에 꺼낼 돈을 인출률로 나눕니다. 연금 등이 나오기 전에 달성하면
          그때까지 모자라는 돈을 이자 없이 더합니다. 이 금액이 연금을 아예 뺀
          목표보다 커지면 연금을 뺀 목표를 씁니다. 연금 수입은 세금을 뺀
          금액으로 넣으세요.
        </p>
        <h3>인출률 4%</h3>
        <p>
          미국 주식과 채권의 과거 자료에서 30년 동안 돈이 남은 비율을 찾은
          연구로 널리 알려진 값입니다. 물가만큼 인출액을 늘리는 조건이라 이
          화면의 계산과는 다릅니다. 더 오래 써야 하거나 한국에서 쓸 때도
          맞는다는 보장은 없으니, 낮춘 값과도 비교해 보세요.
        </p>
        <h3>세금과 비용</h3>
        <p>
          국내 증권사 일반계좌에서 미국 상장 ETF를 가진 경우로 보고, 판 금액의
          수익에서 한 해 250만원을 뺀 나머지에 22%를 매깁니다. 모아 둔 투자금은
          지금 금액을 산 가격으로 봅니다. 이미 오른 상태라면 세금은 더
          늘어납니다. 달성한 뒤에는 12개월마다 한 해치 세금을 냅니다.
          배당소득세, 금융소득종합과세, 건강보험료, 보수, 환율은 따로 빼지
          않습니다. 건강보험료는 쓸 돈에 포함하세요.
        </p>
        <h3>쓰기</h3>
        <p>
          달성한 달부터 투자를 멈추고 매월 초 같은 금액을 꺼냅니다. 연금 등이
          나오면 그만큼 덜 꺼냅니다. 연금이 쓸 돈보다 많아도 남는 돈은 다시
          투자하지 않습니다.
        </p>
        <div className="accountSources">
          <a href="https://www.nts.go.kr/nts/na/ntt/selectNttInfo.do?mi=13452&nttSn=1350977">
            해외주식 세금
          </a>
          <a href="https://www.financialplanningassociation.org/sites/default/files/2021-05/It%20Was%2020%20Years%20Ago%20Today.pdf">
            4% 인출률 연구
          </a>
        </div>
      </div>
    </details>
  )
}
