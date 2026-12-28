import { useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { lastAge } from './fire'
import {
  earliestRetire,
  effects,
  incomeAt,
  lasts,
  lifeCases,
  lifeIssue,
  mostSpend,
  runLife,
  type Life,
  type LifeEvent,
  type LifeResult,
} from './life'
import { AccountTabs } from './AccountTabs'
import { policy } from './tax'
import { AgeChart, shortWon, type AgePoint } from './AgeChart'
import { LifeEditor } from './LifeEditor'
import { fmt } from './demo'
import './accounts.css'
import './pension.css'
import './fire.css'
import './life.css'

const money = (n: number) => fmt(n) + '원'
const ageAt = (p: Life, month: number) => p.age + Math.floor(month / 12)
const colors = { out: '#d9622b', in: '#0f9a83', plan: '#566580' }
const colorOf = (e: LifeEvent) =>
  e.kind === 'out'
    ? colors.out
    : e.kind === 'in' || e.kind === 'income'
      ? colors.in
      : colors.plan
/** 만원 as people read it: 1억 2,000만원. */
const manWon = (n: number) => {
  const rest = n % 10_000
  return n < 10_000
    ? `${fmt(n)}만원`
    : `${fmt(Math.floor(n / 10_000))}억${rest ? ` ${fmt(rest)}만` : ''}원`
}
const nameOf = (e: LifeEvent) => e.name.trim() || '이름 없는 사건'
function detailOf(e: LifeEvent) {
  switch (e.kind) {
    case 'out':
      return `투자금에서 ${manWon(e.amount)}을 씁니다`
    case 'in':
      return `${manWon(e.amount)}을 투자금에 넣습니다`
    case 'monthly':
      return e.amount
        ? `월 투자를 ${manWon(e.amount)}으로 바꿉니다`
        : '월 투자를 멈춥니다'
    case 'pause':
      return `월 투자를 ${e.amount}년 쉽니다`
    case 'income':
      return `${e.years}년 동안 매달 ${manWon(e.amount)}을 받아 그만큼 덜 꺼냅니다`
  }
}

export function LifeView({
  note,
  bar,
  p,
  set,
  reset,
  go,
}: {
  note?: string
  bar: ReactNode
  p: Life
  set: (p: Life) => void
  reset: () => void
  go: (hash: string) => void
}) {
  const [open, expand] = useState(
    () => window.matchMedia('(min-width: 901px)').matches,
  )
  const issue = lifeIssue(p)
  const view = useMemo(() => {
    if (lifeIssue(p)) return null
    const r = runLife(p)
    return {
      r,
      plain: p.events.length ? runLife({ ...p, events: [] }) : null,
      changes: effects(p, r),
      cases: lifeCases(p),
      first: earliestRetire(p),
      most: mostSpend(p),
    }
  }, [p])
  return (
    <main id="main" className="accountView pensionView">
      <AccountTabs current="#life" go={go} />
      <div className="accountTitle">
        <h1>인생 타임라인</h1>
        <p>
          결혼, 집 마련, 휴직, 은퇴까지 넣고 투자금이 {lastAge}세까지 이어지는지
          봅니다.
        </p>
        <span>{policy.year}년 세법 · 직접 정한 수익률</span>
      </div>
      {note && (
        <div className="periodNotice" role="status">
          {note}
        </div>
      )}
      {bar}
      <div className="accountLayout">
        <LifeEditor p={p} set={set} reset={reset} open={open} expand={expand} />
        <div className="accountResults">
          {view ? (
            <Result p={p} {...view} set={set} />
          ) : (
            <section className="accountPanel surface">
              <h2>조건을 확인해 주세요</h2>
              <p role="alert">{issue}</p>
              {!open && (
                <button onClick={() => expand(true)}>내 계획 열기</button>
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
  plain,
  changes,
  cases,
  first,
  most,
  set,
}: {
  p: Life
  r: LifeResult
  plain: LifeResult | null
  changes: ReturnType<typeof effects>
  cases: ReturnType<typeof lifeCases>
  first: number | null
  most: number | null
  set: (p: Life) => void
}) {
  const top = useRef<HTMLElement>(null)
  const apply = (change: Partial<Life>) => {
    set({ ...p, ...change })
    top.current!.focus({ preventScroll: true })
    top.current!.scrollIntoView({ block: 'start' })
  }
  const early = r.shortages.filter((s) => s.month < r.retireAt)
  const ok = lasts(r)
  const empty = r.emptyAt !== null && ageAt(p, r.emptyAt)
  const late = r.shortages.find((s) => s.month >= r.retireAt)
  const named = (id: number | null) => {
    const e = p.events.find((o) => o.id === id)
    return e ? nameOf(e) : '양도소득세'
  }
  return (
    <>
      <section
        ref={top}
        tabIndex={-1}
        className="accountPanel surface pensionTop fireTop"
      >
        <h2>{p.retire}세에 은퇴하는 이 계획은</h2>
        <strong className="pensionMonthly">
          {ok
            ? `${lastAge}세까지 이어집니다`
            : empty !== false
              ? `${empty}세에 돈이 바닥납니다`
              : `${ageAt(p, late!.month)}세에 돈이 모자랍니다`}
        </strong>
        <p>
          은퇴한 뒤 매달 {fmt(p.spend)}만원을 씁니다
          {p.income > 0 &&
            `. ${Math.max(p.incomeAge, p.retire)}세부터는 연금 등으로 ${fmt(p.income)}만원을 채웁니다`}
          .
          {r.missing > 0.5 &&
            ` ${lastAge}세까지 쓰려면 모두 ${shortWon(r.missing)}원이 더 필요합니다.`}
        </p>
        <dl className="pensionFlow">
          <div>
            <dt>은퇴할 때 자산</dt>
            <dd>{money(r.atRetire)}</dd>
            <small>{p.retire}세 · 세금 내기 전</small>
          </div>
          <div>
            <dt>넣은 돈</dt>
            <dd>{money(r.paid)}</dd>
            <small>모아 둔 돈과 들어온 목돈 포함</small>
          </div>
          <div>
            <dt>{lastAge}세에 남는 돈</dt>
            <dd>{money(r.left)}</dd>
            <small>은퇴한 뒤 연 {p.after}%</small>
          </div>
        </dl>
        {early.length > 0 && (
          <div className="accountDiff fireEmpty" role="status">
            {early.map((s) => (
              <p key={`${s.id}-${s.month}`}>
                <b>
                  {ageAt(p, s.month)}세 {named(s.id)}에 {shortWon(s.amount)}원이
                  모자랍니다.
                </b>
              </p>
            ))}
            <p>
              모자란 돈은 대출 등으로 따로 마련한다고 보고 계산을 이어 갔습니다.
              갚는 돈과 이자는 들어 있지 않습니다.
            </p>
          </div>
        )}
      </section>
      <section className="accountPanel surface">
        <h2>나이별 자산</h2>
        <LifeChart p={p} r={r} plain={plain} />
      </section>
      <Timeline p={p} r={r} changes={changes} />
      <section className="accountPanel surface">
        <h2>언제 은퇴하고 얼마를 쓸 수 있을까</h2>
        <p>
          다른 조건을 그대로 두고 {lastAge}세까지 돈이 남는 경계를 찾았습니다.
          수익률이 낮아지면 이 경계도 바뀝니다.
        </p>
        <ul className="fireWays">
          <li>
            <h3>매달 {fmt(p.spend)}만원을 쓴다면</h3>
            <span>
              <b>
                {first === null ? '은퇴하기 어렵습니다' : `${first}세 은퇴`}
              </b>
              <small>
                {first === null
                  ? `${lastAge - 1}세에 은퇴해도 모자랍니다`
                  : '가장 빠른 은퇴 나이'}
              </small>
            </span>
            {first !== null && first !== p.retire && (
              <button
                aria-label={`적용: ${first}세 은퇴`}
                onClick={() => apply({ retire: first })}
              >
                적용
              </button>
            )}
          </li>
          <li>
            <h3>{p.retire}세에 은퇴한다면</h3>
            <span>
              <b>
                {most === null
                  ? '쓸 수 있는 돈이 없습니다'
                  : `매달 ${fmt(most)}만원`}
              </b>
              <small>
                {most === null
                  ? '은퇴 뒤 사건에 쓸 돈부터 모자랍니다'
                  : '은퇴한 뒤 쓸 수 있는 가장 큰 돈'}
              </small>
            </span>
            {most !== null && most !== p.spend && (
              <button
                aria-label={`적용: 매달 ${fmt(most)}만원`}
                onClick={() => apply({ spend: most })}
              >
                적용
              </button>
            )}
          </li>
        </ul>
      </section>
      <section className="accountPanel surface">
        <h2>수익률이 달라지면</h2>
        <p>
          일하는 동안과 은퇴한 뒤의 수익률을 함께 2%p씩 낮추고 높였습니다.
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
                {result.emptyAt !== null
                  ? `${ageAt(p, result.emptyAt)}세에 바닥`
                  : lasts(result)
                    ? `${lastAge}세까지 이어짐`
                    : '은퇴 뒤 사건에 모자람'}
              </b>
              <span>은퇴할 때 {shortWon(result.atRetire)}원</span>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}

function LifeChart({
  p,
  r,
  plain,
}: {
  p: Life
  r: LifeResult
  plain: LifeResult | null
}) {
  const last = r.path.length - 1
  const days = new Map<number, LifeEvent[]>()
  for (const e of p.events) {
    const month = 12 * (e.age - p.age)
    days.set(month, [...(days.get(month) ?? []), e])
  }
  // One point a year, and the month before an event so its step stays steep.
  const months = [
    ...new Set([
      ...Array.from({ length: last / 12 + 1 }, (_, i) => 12 * i),
      ...[...days.keys()].filter((m) => m > 0).map((m) => m - 1),
      ...(r.emptyAt === null ? [] : [Math.min(last, r.emptyAt)]),
    ]),
  ].sort((a, b) => a - b)
  const points = months.map((m): AgePoint => {
    const today = days.get(m)
    return {
      at: p.age + m / 12,
      label:
        `${ageAt(p, m)}세${m % 12 ? ` ${m % 12}개월` : ''}` +
        (today ? ` ${today.map(nameOf).join(', ')}` : ''),
      value: r.path[m],
      dash: plain?.path[m],
      color: today && colorOf(today[0]),
    }
  })
  return (
    <AgeChart
      points={points}
      seam={months.indexOf(r.retireAt)}
      mark={`${p.retire}세 은퇴`}
      label="나이별 자산과 인생 사건"
      names={{
        value: '자산',
        line: '내 계획',
        dash: '사건이 없다면',
      }}
      whole
    />
  )
}

type Stop = {
  month: number
  title: string
  detail: string
  color: string
  value?: number
  effect?: string
}

function Timeline({
  p,
  r,
  changes,
}: {
  p: Life
  r: LifeResult
  changes: ReturnType<typeof effects>
}) {
  const at = (age: number) => 12 * (age - p.age)
  const end = at(lastAge)
  const change = (e: LifeEvent) => {
    const { early, change, emptyWithout } = changes.get(e.id)!
    if (Math.abs(change) < 0.5) {
      if (e.kind === 'income' && e.age + e.years! <= p.retire)
        return '은퇴 전에 끝나 계산에 들어가지 않습니다'
      if (emptyWithout !== null && emptyWithout !== r.emptyAt)
        return `이 사건이 없다면 ${ageAt(p, emptyWithout)}세에 바닥납니다`
      return e.age >= p.retire && (e.kind === 'monthly' || e.kind === 'pause')
        ? '은퇴한 뒤라 달라지는 것이 없습니다'
        : undefined
    }
    return `${early ? `${p.retire}세 은퇴 자산` : `${lastAge}세에 남는 돈`} ${
      change < 0 ? '−' : '+'
    }${shortWon(Math.abs(change))}원`
  }
  const stops: Stop[] = [
    {
      month: 0,
      title: '지금',
      detail: p.retire > p.age ? `매달 ${fmt(p.monthly)}만원씩 투자` : '',
      color: '#2864f6',
      value: r.path[0],
    },
    ...p.events.map((e) => ({
      month: at(e.age),
      title: nameOf(e),
      detail: detailOf(e),
      color: colorOf(e),
      value: r.path[at(e.age)],
      effect: change(e),
    })),
    {
      month: r.retireAt,
      title: '은퇴',
      detail: `투자를 멈추고 매달 ${fmt(p.spend)}만원 쓰기`,
      color: '#2864f6',
      value: r.atRetire,
    },
  ]
  if (p.income > 0 && at(p.incomeAge) > r.retireAt && p.incomeAge < lastAge)
    stops.push({
      month: at(p.incomeAge),
      title: '연금 등 시작',
      detail: `매달 ${fmt(p.income)}만원을 받아 투자금에서는 ${fmt(Math.max(0, p.spend - incomeAt(p, at(p.incomeAge))))}만원만 꺼냅니다`,
      color: '#2864f6',
      value: r.path[at(p.incomeAge)],
    })
  for (const e of p.events) {
    const until = e.kind === 'income' ? e.age + e.years! : lastAge
    if (until < lastAge && until > p.retire)
      stops.push({
        month: at(until),
        title: `${nameOf(e)} 끝`,
        detail: `이제 투자금에서 매달 ${fmt(Math.max(0, p.spend - incomeAt(p, at(until))))}만원을 꺼냅니다`,
        color: colors.plan,
        value: r.path[at(until)],
      })
  }
  if (r.emptyAt !== null && r.emptyAt < end)
    stops.push({
      month: r.emptyAt,
      title: '돈이 바닥남',
      detail: '이때부터 쓸 돈이 모자랍니다',
      color: '#cf253b',
    })
  stops.push({
    month: end,
    title: '계산 끝',
    detail: '',
    color: '#2864f6',
    value: r.left,
  })
  stops.sort((a, b) => a.month - b.month)
  return (
    <section className="accountPanel surface">
      <h2>내 인생 타임라인</h2>
      {p.events.length > 0 && (
        <p>사건마다 그 일이 없을 때와 견주어 달라지는 금액을 적었습니다.</p>
      )}
      <ol className="lifeLine">
        {stops.map((s, i) => (
          <li key={i} style={{ '--dot': s.color } as React.CSSProperties}>
            <b>{ageAt(p, s.month)}세</b>
            <div>
              <h3>{s.title}</h3>
              {s.detail && <span>{s.detail}</span>}
              {s.effect && <em>{s.effect}</em>}
            </div>
            {s.value !== undefined && (
              <span className="lifeValue">
                <small>자산</small> {shortWon(s.value)}원
              </span>
            )}
          </li>
        ))}
      </ol>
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
          KR-LIFE-2027.1 · {policy.reviewed} 확인. {policy.year}년 세법이 끝까지
          그대로라고 가정합니다. 매년 같은 수익률이 이어진다고 보므로 중간의 큰
          하락은 나타나지 않습니다. 은퇴 직후 크게 하락하면 돈이 더 빨리 바닥날
          수 있습니다.
        </p>
        <h3>일하는 동안</h3>
        <p>
          매월 말에 투자하고 수익률은 매달 복리로 반영합니다. 월 투자금은
          12개월마다 정한 비율로 늘고, 금액을 바꾸면 그때부터 다시 셉니다. 쉬는
          동안에는 넣지 않으며, 다시 시작할 때는 쉬지 않았을 때의 금액을
          넣습니다.
        </p>
        <h3>인생 사건</h3>
        <p>
          나이는 오늘이 생일이라고 보고 세며, 사건은 그 나이가 되는 날
          일어납니다. 같은 날에는 들어오는 돈을 먼저 더합니다. 쓸 돈이
          투자금보다 많으면 있는 만큼만 쓰고 모자란 금액을 알려 드립니다.
          상속·증여세와 퇴직소득세는 계산하지 않으니 세금을 뺀 금액을 넣으세요.
        </p>
        <h3>은퇴한 뒤</h3>
        <p>
          은퇴하는 날 투자를 멈추고 매월 초에 쓸 돈을 꺼냅니다. 연금 등이 나오면
          그만큼 덜 꺼내고, 쓸 돈보다 많이 받아도 남는 돈을 다시 투자하지는
          않습니다. 은퇴 전에 받는 돈은 반영하지 않습니다.
        </p>
        <h3>세금과 비용</h3>
        <p>
          국내 증권사 일반계좌에서 미국 상장 ETF를 가진 경우로 보고, 12개월 동안
          판 금액의 수익에서 250만원을 뺀 나머지에 22%를 매겨 그해 끝에 냅니다.
          모아 둔 투자금은 지금 금액을 산 가격으로 봅니다. 배당소득세,
          금융소득종합과세, 건강보험료, 보수, 환율은 따로 빼지 않습니다.
        </p>
        <div className="accountSources">
          <a href="https://www.nts.go.kr/nts/na/ntt/selectNttInfo.do?mi=13452&nttSn=1350977">
            해외주식 세금
          </a>
        </div>
      </div>
    </details>
  )
}
