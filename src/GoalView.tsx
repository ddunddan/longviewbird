import { useMemo, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { AgeChart, type AgePoint } from './AgeChart'
import { ageAt, cell, dateOf, money, said, span, yearly } from './compare'
import { fmt } from './demo'
import { Field } from './Field'
import { lastAge } from './fire'
import {
  deadlines,
  goalCases,
  goalIssue,
  goalPolicy,
  more,
  runGoal,
  type Goal,
  type GoalResult,
} from './goal'
import { PlanPage, useAnswer } from './PlanPage'
import { RateGuide } from './RateGuide'
import { policy } from './tax'
import { WayList } from './WayList'

export function GoalView({
  bar,
  p,
  set,
  reset,
  go,
  plan,
}: {
  bar: ReactNode
  p: Goal
  set: (p: Goal) => void
  reset: () => void
  go: (hash: string) => void
  plan: () => void
}) {
  const issue = goalIssue(p)
  const view = useMemo(
    () =>
      goalIssue(p)
        ? null
        : {
            r: runGoal(p),
            dates: deadlines(p),
            extra: more(p),
            cases: goalCases(p),
          },
    [p],
  )
  const field = (key: keyof Goal, name: string, unit: string) => (
    <Field
      name={name}
      unit={unit}
      value={p[key]}
      update={(n) => set({ ...p, [key]: n })}
    />
  )
  return (
    <PlanPage
      current="#goal"
      go={go}
      title="1억 모으기"
      lead="정한 금액이 언제 모이는지, 원하는 때까지 모으려면 매달 얼마를 넣어야 하는지 계산합니다."
      bar={bar}
      reset={reset}
      issue={issue}
      basis={<Basis />}
      fields={
        <>
          <h2>목표</h2>
          {field('goal', '목표 금액', '만원')}
          <p>1억원은 10,000만원입니다. 5억이나 10억도 넣을 수 있습니다.</p>
          <h2>모으기</h2>
          {field('age', '지금 나이', '세')}
          <div className="accountPair">
            {field('value', '모아 둔 돈', '만원')}
            {field('monthly', '매월 투자', '만원')}
          </div>
          <div className="accountPair">
            {field('raise', '매년 늘리기', '%')}
            {field('growth', '연 수익률', '%')}
          </div>
          <RateGuide dividends={false} pension />
        </>
      }
    >
      {view && (
        <Result
          p={p}
          {...view}
          update={(monthly) => set({ ...p, monthly })}
          go={go}
          plan={plan}
        />
      )}
    </PlanPage>
  )
}

function Result({
  p,
  r,
  dates,
  extra,
  cases,
  update,
  go,
  plan,
}: {
  p: Goal
  r: GoalResult
  dates: ReturnType<typeof deadlines>
  extra: ReturnType<typeof more>
  cases: ReturnType<typeof goalCases>
  update: (monthly: number) => void
  go: (hash: string) => void
  plan: () => void
}) {
  const { months, netMonths, twice } = r
  const goal = said(p.goal)
  const grown = r.value - r.paid
  const tax = r.value - r.net
  const [top, show] = useAnswer()
  const apply = (monthly: number) => () => {
    update(monthly)
    show()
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
            : `${goal}이 모이는 때`}
        </h2>
        <strong className="pensionMonthly">
          {months === null
            ? '아직 닿지 않습니다'
            : months === 0
              ? '이미 모았습니다'
              : dateOf(months)}
        </strong>
        <p>
          {months === null
            ? `이 조건으로는 ${goal}에 닿지 못합니다. 아래에서 매달 얼마가 필요한지 확인해 보세요.`
            : months > 0 &&
              `지금부터 ${span(months)} 뒤, ${ageAt(p, months)}세입니다. `}
          {!!months &&
            (tax < 0.5
              ? '그날 모두 팔아도 낼 세금이 없습니다.'
              : `그날 모두 팔면 세금 ${money(tax)}을 냅니다. ` +
                (netMonths === null
                  ? `세금까지 내고 ${goal}이 남는 때는 ${lastAge}세 전에 오지 않습니다.`
                  : netMonths === months
                    ? `세금을 내고도 ${goal}이 남습니다.`
                    : `세금까지 내고 ${goal}이 남는 때는 ${dateOf(netMonths)}입니다.`))}
        </p>
        <dl className="pensionFlow">
          <div>
            <dt>넣은 돈</dt>
            <dd>{money(r.paid)}</dd>
            <small>모아 둔 {fmt(p.value)}만원 포함</small>
          </div>
          <div>
            <dt>{grown < -0.5 ? '줄어든 돈' : '불어난 돈'}</dt>
            <dd>{money(Math.abs(grown))}</dd>
            <small>연 {p.growth}% · 세금 내기 전</small>
          </div>
          <div>
            <dt>모두 팔면 받는 돈</dt>
            <dd>{money(r.net)}</dd>
            <small>양도소득세를 뺀 금액</small>
          </div>
        </dl>
      </section>
      <section className="accountPanel surface">
        <h2>나이별 평가액</h2>
        <GoalChart p={p} r={r} />
        {!!months && (
          <div className="accountDiff" role="status">
            <p>
              {twice === null ? (
                `그다음 ${goal}은 ${lastAge}세 전에 모이지 않습니다.`
              ) : (
                <>
                  <b>
                    그다음 {goal}은 {span(twice - months)} 만에 모입니다.
                  </b>{' '}
                  {twice - months < months
                    ? `처음 ${goal}까지는 ${span(months)} 걸립니다. 먼저 모은 돈도 함께 불어나 시간이 줄어듭니다.`
                    : `처음 ${goal}까지는 ${span(months)} 걸립니다.`}
                </>
              )}
            </p>
          </div>
        )}
      </section>
      {months !== 0 && (
        <section className="accountPanel surface">
          <h2>기한 안에 모으려면</h2>
          <p>
            {goal}을 정한 기한까지 모으는 데 필요한 가장 작은 월 투자금입니다.
          </p>
          <WayList
            rows={dates.map(({ years, monthly }) => ({
              name: `${years}년 안에`,
              lead:
                monthly === null
                  ? '매달 1억원을 넣어도 닿지 않습니다'
                  : monthly === 0
                    ? '더 넣지 않아도 됩니다'
                    : `매달 ${fmt(monthly)}만원`,
              note: `${p.age + years}세까지`,
              ...(monthly !== null &&
                p.value + monthly > 0 && { apply: apply(monthly) }),
            }))}
          />
          {p.raise > 0 && (
            <p>첫해 금액입니다. 해마다 {p.raise}%씩 늘린다고 봅니다.</p>
          )}
        </section>
      )}
      {months !== 0 && extra.length > 0 && (
        <section className="accountPanel surface">
          <h2>조금 더 넣으면</h2>
          <WayList
            rows={extra.map((w) => {
              const gap =
                months === null || w.months === null ? null : months - w.months
              return {
                name: `매달 ${w.add}만원 더 넣으면`,
                lead:
                  w.months === null
                    ? '아직 닿지 않습니다'
                    : gap === null
                      ? `${ageAt(p, w.months)}세에 모입니다`
                      : gap
                        ? `${span(gap)} 빨라집니다`
                        : '모이는 달은 같습니다',
                note: w.months === null ? undefined : dateOf(w.months),
                apply: apply(w.monthly),
              }
            })}
          />
        </section>
      )}
      {r.marks.length > 0 && (
        <section className="accountPanel surface">
          <h2>금액별로 모이는 때</h2>
          <div className="table folioTable goalTable">
            <table>
              <thead>
                <tr>
                  <td />
                  <th scope="col">모이는 때</th>
                  <th scope="col">나이</th>
                  <th scope="col">넣은 돈</th>
                </tr>
              </thead>
              <tbody>
                {r.marks.map((m) => (
                  <tr key={m.goal}>
                    <th scope="row">
                      {said(m.goal)}
                      {m.goal === p.goal && <small> 목표</small>}
                    </th>
                    {m.months === null ? (
                      <td colSpan={3}>{lastAge}세까지 닿지 않음</td>
                    ) : (
                      <>
                        <td>{dateOf(m.months)}</td>
                        <td>{ageAt(p, m.months)}세</td>
                        <td>{cell(m.paid)}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>팔기 전 평가액 기준입니다. 넣은 돈의 단위는 원입니다.</p>
        </section>
      )}
      {months !== 0 && (
        <section className="accountPanel surface">
          <h2>수익률이 달라지면</h2>
          <p>
            같은 돈을 넣고 수익률만 바꿨습니다. 비관과 낙관은 2%p씩 낮추고 높인
            값이며 확률이나 전망이 아닙니다.
          </p>
          <div className="pensionCases goalCases">
            {cases.map((c) => (
              <div key={c.name}>
                <h3>{c.name}</h3>
                <small>연 {c.growth}%</small>
                <b>{c.months === null ? '닿지 않음' : dateOf(c.months)}</b>
                <span>
                  {c.months !== null &&
                    `${span(c.months)} · ${ageAt(p, c.months)}세`}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
      <section className="pensionPrompt surface fireNext">
        <span>
          같은 조건으로 일을 그만둘 수 있는 날을 찾거나, 계좌를 나눠 담으면
          세금이 얼마나 달라지는지 볼 수 있습니다.
        </span>
        <div className="splitJoin">
          <button onClick={plan}>
            경제적 자유 달성일 보기
            <ChevronRight size={16} />
          </button>
          <button onClick={() => go('#split')}>
            계좌 나눠 담기 보기
            <ChevronRight size={16} />
          </button>
        </div>
      </section>
    </>
  )
}

function GoalChart({ p, r }: { p: Goal; r: GoalResult }) {
  const last = r.path.length - 1
  const seam = r.months ?? last
  const months = yearly(last, seam)
  const points = months.map((m): AgePoint => ({
    at: p.age + m / 12,
    label: `${ageAt(p, m)}세${m % 12 ? ` ${m % 12}개월` : ''}`,
    value: r.path[m].value,
    dash: r.path[m].paid,
  }))
  return (
    <AgeChart
      points={points}
      seam={months.indexOf(seam)}
      mark={r.months === null ? '' : `${ageAt(p, seam)}세 ${said(p.goal)}`}
      label="나이별 평가액과 넣은 돈"
      names={{ value: '평가액', line: '평가액', dash: '넣은 돈' }}
      whole
    />
  )
}

function Basis() {
  return (
    <>
      <p>
        {goalPolicy} · 2026-12-26 확인. {policy.year}년 세법이 끝까지 그대로라고
        가정합니다. 매년 같은 수익률이 이어진다고 보므로 중간의 하락은 나타나지
        않습니다. 실제로는 목표를 앞두고 크게 줄어들 수 있습니다.
      </p>
      <h3>모으기</h3>
      <p>
        이번 달 말부터 매달 넣고 수익률은 매달 복리로 반영합니다. 12개월마다 월
        투자금을 정한 비율만큼 늘립니다. 평가액이 목표와 같거나 커지는 첫 달을
        모이는 때로 봅니다. 나이는 오늘이 생일이라고 보고 셉니다.
      </p>
      <h3>세금</h3>
      <p>
        국내 증권사 일반계좌에서 미국 상장 ETF를 가진 경우입니다. 하루에 모두
        팔아 이익에서 250만원을 뺀 나머지에 22%를 냅니다. 모아 둔 돈은 지금
        금액을 산 가격으로 봅니다. 이미 오른 상태라면 세금은 더 늘어납니다.
      </p>
      <h3>예금과 적금</h3>
      <p>
        원금이 줄지 않는 대신 이자에서 15.4%를 떼므로 이 화면의 세금과 다릅니다.
        적금으로 모은다면 세금을 뺀 이율을 연 수익률에 넣고 모이는 때만 보세요.
        연 3%라면 약 2.5%입니다. 적금은 보통 단리로 계산하므로 실제보다 조금
        빠르게 나올 수 있습니다.
      </p>
      <h3>계산하지 않는 것</h3>
      <p>배당소득세, 보수, 수수료, 환율 변화는 따로 빼지 않습니다.</p>
      <div className="accountSources">
        <a href="https://www.nts.go.kr/nts/na/ntt/selectNttInfo.do?mi=13452&nttSn=1350977">
          해외주식 세금
        </a>
        <a href="https://www.law.go.kr/법령/소득세법/제129조">이자소득 세율</a>
      </div>
    </>
  )
}
