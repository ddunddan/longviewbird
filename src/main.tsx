import { readChecks } from './tax'
import { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowDownRight,
  Bookmark,
  Check,
  ChevronRight,
  CircleHelp,
  FlaskConical,
  PanelLeftOpen,
  Pencil,
  SlidersHorizontal,
  Database,
  ListChecks,
} from 'lucide-react'
import {
  initial,
  themePlan,
  hasPast,
  detailOf,
  fxLabel,
  yearsOf,
  episodes,
  fmt,
  pct,
  simulate,
  problem,
  type Plan,
  type Row,
} from './demo'
import { Editor, Saved, SymbolIcon } from './Editor'
import { Notes, Report, Ledger } from './Statement'
import { Chart } from './Chart'
import { Sheet, type Overlay } from './Sheet'
import type { loadMarket } from './marketSource'
import { type FundTicker, findFund } from './themeCatalog'
import { Accounts } from './AccountView'
import { PensionView, type PensionCarry } from './PensionView'
import { Daily } from './Daily'
import { Themes, ThemeCriteria } from './Themes'
import { BetaNotice } from './BetaNotice'
import { Scenarios, useScenarios } from './Scenarios'
import { ModeBar, Outcome, type Final, type Mode } from './Flow'
import { Wordmark } from './BirdBrand'
import './style.css'
import './bird.css'

const storage = 'longviewbird:demo:2'
function read(): Plan[] {
  try {
    const saved =
      localStorage.getItem(storage) ?? localStorage.getItem('longview:demo:2')
    const items = JSON.parse(
      saved ?? localStorage.getItem('longview:demo:1') ?? '[]',
    )
    if (!Array.isArray(items)) return []
    const plans: Plan[] = []
    for (const item of items) {
      if (
        !item ||
        !Array.isArray(item.holdings) ||
        item.holdings.some((h: unknown) => !h)
      )
        continue
      const { initial, monthly, years, fixed, future, rate } = item
      const holdings = item.holdings.map(
        ({ id, weight }: Plan['holdings'][number]) => ({ id, weight }),
      )
      const plan = {
        holdings,
        initial,
        monthly,
        years,
        fixed,
        future,
        rate,
        tax: saved === null ? 'standard' : item.tax,
        detail: saved === null ? undefined : item.detail,
        checks:
          saved !== null && item.tax === 'checked'
            ? readChecks(item.checks)
            : undefined,
      }
      if (
        !problem(plan) &&
        !plans.some((v) => JSON.stringify(v) === JSON.stringify(plan))
      )
        plans.push(plan)
      if (plans.length === 20) break
    }
    return plans
  } catch {
    return []
  }
}
function History({ rows, risk }: { rows: Row[]; risk: boolean }) {
  return (
    <div className="table">
      <table>
        <thead>
          <tr>
            <th>월</th>
            <th>{risk ? '고점 대비' : '납입 원금'}</th>
            <th>평가액</th>
          </tr>
        </thead>
        <tbody>
          {[...rows].reverse().map((r) => (
            <tr key={r.month}>
              <td>{r.label}</td>
              <td>{risk ? pct(r.drop) : fmt(r.paid) + '원'}</td>
              <td>{fmt(r.value)}원</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
function App() {
  const [plan, update] = useState(initial)
  const [route, setRoute] = useState(location.hash)
  const pension = route === '#pension'
  const accounts = route === '#accounts' || pension
  const drawdown = route === '#risk'
  const daily = route === '#daily' || drawdown
  const explore = route.startsWith('#themes')
  // A ticker chosen in the theme catalog, preselected when daily data has it.
  const [focus, setFocus] = useState<string | null>(null)
  // The monthly plan handed to the daily view, so amounts are not retyped.
  const [carry, setCarry] = useState<Plan | null>(null)
  const [pensionPlan, setPensionPlan] = useState<PensionCarry | null>(null)
  const [cached, cache] = useState<Awaited<ReturnType<typeof loadMarket>>>()
  const [draftFund, draftFor] = useState<FundTicker | null>(null)
  // Retain a file across the three research screens only, including history navigation.
  useEffect(() => {
    if (!daily && !explore) cache(undefined)
    if (!daily) {
      setFocus(null)
      setCarry(null)
    }
  }, [daily, explore])
  useEffect(() => {
    if (!pension) setPensionPlan(null)
  }, [pension])
  const go = (hash: string) => {
    location.hash = hash
    setRoute(hash)
    open(null)
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    const onChange = () => {
      if (location.hash === '#main') return
      setRoute(location.hash)
      toggle(false)
      open(null)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  const [overlay, open] = useState<Overlay | null>(null)
  const [risk, toggle] = useState(false)
  const [usd, setUsd] = useState(false)
  const [plans, setPlans] = useState(read)
  const [error, fail] = useState('')
  const detail = detailOf(plan)
  const years = yearsOf(plan)
  const result = useMemo(() => simulate(plan), [plan])
  const { rows, filled } = result
  const events = useMemo(() => episodes(rows), [rows])
  const [spread, setSpread] = useState(2)
  const scenarios = useScenarios(plan, rows, spread)
  const last = rows.at(-1)!
  const stored = plans.find((p) => JSON.stringify(plan) === JSON.stringify(p))
  function save(next: Plan[]) {
    try {
      localStorage.setItem(storage, JSON.stringify(next))
      localStorage.removeItem('longview:demo:2')
      setPlans(next)
      fail('')
    } catch {
      fail('브라우저 저장소를 사용할 수 없습니다. 저장 권한을 확인해 주세요.')
    }
  }
  const edit = () => open('투자 조건')
  const guide = () => open('계산 기준')
  const apply = (next: Plan) => {
    if (daily || explore || accounts) page(false)
    update(next)
    open(null)
    fail('')
    window.scrollTo(0, 0)
  }
  const page = (v: boolean) => {
    if (daily || explore || accounts) {
      go('')
    }
    toggle(v)
    window.scrollTo(0, 0)
  }
  const worst = events[0]
  // Switching between past and future keeps every other condition. The daily
  // view receives the plan and reports what it could not reuse.
  const choose = (mode: Mode) => {
    if (mode === 'past' && !hasPast(plan)) return
    if (mode === 'daily') {
      setFocus(
        plan.holdings.length === 1 && findFund(plan.holdings[0].id)
          ? plan.holdings[0].id
          : null,
      )
      setCarry(plan)
      go('#daily')
      return
    }
    page(false)
    update({ ...plan, future: mode === 'future' })
    fail('')
  }
  const final: Final =
    last.takeHome !== null
      ? {
          amount: fmt(last.takeHome) + '원',
          note: '예상 양도세 ' + fmt(last.capitalTax ?? 0) + '원 차감',
        }
      : {
          reason: result.assessment.reason,
          fix:
            plan.tax === 'excluded'
              ? '투자 조건의 세후 수령액 추정에서 기본 가정을 고르면 계산합니다.'
              : last.limitYear
                ? '연도별 추가 세액을 알 수 없습니다.'
                : '투자 조건에서 가정을 확인하세요.',
          action: ['조건 수정', edit],
        }
  return (
    <>
      <a
        className="skip"
        href="#main"
        onClick={(e) => {
          e.preventDefault()
          const main = document.querySelector('main')
          if (main) {
            main.tabIndex = -1
            main.focus()
          }
        }}
      >
        본문 바로가기
      </a>
      <header>
        <div className="navInner">
          <div className="identity">
            <a className="brand" href="./" aria-label="Longviewbird">
              <Wordmark />
            </a>
            <button
              className="betaTag"
              aria-label="Beta · 공개 베타 안내"
              onClick={() => open('공개 베타 안내')}
            >
              Beta
            </button>
          </div>
          <nav aria-label="분석 메뉴">
            <button
              aria-pressed={!daily && !explore && !accounts}
              onClick={() => page(false)}
            >
              투자 시뮬레이터
            </button>
            <button
              aria-pressed={daily && !drawdown}
              onClick={() => go('#daily')}
            >
              일별 분석
            </button>
            <button aria-pressed={drawdown} onClick={() => go('#risk')}>
              하락 분석
            </button>
            <button aria-pressed={explore} onClick={() => go('#themes')}>
              테마 탐색
            </button>
            <button aria-pressed={accounts} onClick={() => go('#pension')}>
              계좌·연금
            </button>
            <button
              className="savedNav"
              aria-label={
                '저장한 조건' + (plans.length ? ' ' + plans.length : '')
              }
              onClick={() => open('저장한 조건')}
            >
              <Bookmark size={17} aria-hidden="true" />
              <span>저장한 조건</span>
              {plans.length > 0 && <small>{plans.length}</small>}
            </button>
          </nav>
          <div className="tools">
            {accounts ? (
              <button
                className="demo"
                onClick={() => {
                  const notes =
                    document.querySelector<HTMLDetailsElement>('.accountNotes')
                  if (notes) {
                    notes.open = true
                    notes
                      .querySelector('summary')
                      ?.focus({ preventScroll: true })
                    notes.scrollIntoView({ block: 'start' })
                  }
                }}
              >
                <ListChecks size={15} />
                계산 근거
              </button>
            ) : explore ? (
              <button className="demo" onClick={() => open('테마 선정 기준')}>
                <ListChecks size={15} />
                선정 기준
              </button>
            ) : daily ? (
              <button className="demo" onClick={() => open('자료와 계산 기준')}>
                <Database size={15} />
                자료 안내
              </button>
            ) : (
              <>
                <button
                  className="demo"
                  onClick={() => open('가상 데이터 안내')}
                >
                  <FlaskConical size={15} />
                  가상 데이터
                </button>
                <button
                  className="icon bare"
                  aria-label="이용 안내"
                  onClick={guide}
                >
                  <CircleHelp size={21} />
                </button>
              </>
            )}
          </div>
        </div>
      </header>
      {location.hostname ===
        'longview-invest-simulator.soonlio.workers.dev' && (
        <aside className="addressNotice">
          <a
            href={
              'https://longviewbird.soonlio.workers.dev/' +
              (daily || explore || accounts ? route : '')
            }
          >
            새 주소에서 열기
          </a>{' '}
          이 주소에 저장한 조건은 여기서 계속 사용할 수 있어요. 새 주소와는
          동기화되지 않아요.
        </aside>
      )}
      {pension ? (
        <PensionView carry={pensionPlan} go={go} />
      ) : accounts ? (
        <Accounts go={go} home={() => page(false)} />
      ) : daily ? (
        <Daily
          carry={carry}
          cached={cached}
          cache={cache}
          pastEnabled={hasPast(plan)}
          clearCarry={() => setCarry(null)}
          choose={choose}
          overlay={overlay}
          open={open}
          showRisk={drawdown}
          focus={focus}
          clearFocus={() => setFocus(null)}
        />
      ) : explore ? (
        <Themes
          criteria={() => open('테마 선정 기준')}
          market={cached?.market}
          forget={() => cache(undefined)}
          forecast={(ticker) => {
            draftFor(ticker)
            edit()
          }}
          analyze={(ticker, to) => {
            setCarry(null)
            setFocus(ticker)
            go(to)
          }}
        />
      ) : (
        <>
          <button className="tab" onClick={edit}>
            <SlidersHorizontal size={19} />
            투자 조건
            <ChevronRight size={16} />
          </button>
          <main id="main" className={detail ? 'detailedPlan' : undefined}>
            <section className="plan">
              <button className="edit bare" onClick={edit}>
                <span className="logos" aria-hidden="true">
                  {plan.holdings.slice(0, 2).map((h) => (
                    <SymbolIcon key={h.id} id={h.id} />
                  ))}
                </span>
                <span className="desc">
                  <span className="names">
                    {plan.holdings.map((h) => (
                      <span key={h.id}>
                        {h.id} <small>{h.weight}%</small>
                      </span>
                    ))}
                    <Pencil size={15} />
                  </span>
                  <span className="terms">
                    {detail
                      ? '상세 · '
                      : plan.future && '연 ' + plan.rate + '% 가정 · '}
                    {years}년 <i /> 초기 {fmt(plan.initial)}만원 <i /> 매월{' '}
                    {fmt(plan.monthly)}만원
                  </span>
                </span>
                <span className="sr">투자 조건 수정</span>
              </button>
              <button
                className="mobile icon"
                aria-label="투자 조건 열기"
                onClick={edit}
              >
                <PanelLeftOpen size={19} />
              </button>
              <button
                className="save"
                aria-label={stored ? '저장 취소' : '조건 저장'}
                aria-pressed={!!stored}
                onClick={() =>
                  stored
                    ? save(plans.filter((p) => p !== stored))
                    : plans.length >= 20
                      ? fail(
                          '20개까지 저장할 수 있습니다. 저장한 조건에서 하나를 삭제해 주세요.',
                        )
                      : save([plan, ...plans])
                }
              >
                {stored ? <Check size={17} /> : <Bookmark size={17} />}
                <span>{stored ? '저장됨' : '저장'}</span>
              </button>
            </section>
            {error && <p role="alert">{error}</p>}
            {!risk && (
              <ModeBar
                pastEnabled={hasPast(plan)}
                mode={plan.future ? 'future' : 'past'}
                choose={choose}
                sources={
                  detail
                    ? [
                        ['가격·배당', '종목별 직접 가정'],
                        ['환율', fxLabel(detail)],
                      ]
                    : plan.future
                      ? [
                          [
                            '가격',
                            '연 ' + plan.rate + '% 직접 가정 · 배당 제외',
                          ],
                          ['환율', '1달러당 1,400원 고정'],
                        ]
                      : [
                          [
                            '주가·배당',
                            '가상 월별 경로 · 평균 연 7% · 실제 종목과 무관',
                          ],
                          [
                            '환율',
                            plan.fixed
                              ? '1달러당 1,400원 고정'
                              : '가상 월별 환율',
                          ],
                        ]
                }
              />
            )}
            {!risk && plan.future && (
              <button className="futureSummary" onClick={edit}>
                <span>
                  {detail ? (
                    <>
                      <b>연 가격수익률 / 세전 배당률</b>
                      {Object.entries(detail.rates).map(([id, r]) => (
                        <span key={id} className="rateSummary">
                          {id} {r.price}% / {r.dividend}%
                        </span>
                      ))}
                    </>
                  ) : (
                    '가정한 수익률에 따라 결과가 크게 달라져요. 운용사 전망을 참고해 정하고, 아래에서 비관·낙관 결과와 비교해 보세요.'
                  )}
                </span>
                <b>
                  가정 수정 <ChevronRight size={15} />
                </b>
              </button>
            )}
            {filled && (
              <div className="periodNotice fillNotice">
                <p>
                  <b>
                    과거 자료가 부족해 앞쪽 {filled.months / 12}년은 자체
                    생성했습니다.
                  </b>{' '}
                  {filled.from.slice(0, 7).replace('-', '.')}–
                  {filled.until.slice(0, 7).replace('-', '.')} 구간은 모든
                  종목이 연 {filled.rate}%(배당 제외)로 일정하게 오른다고 가정해
                  하락장이 없습니다. 최근 10년도 평균은 같은 연 {filled.rate}
                  %이며 오르내림만 더한 가상 경로입니다.
                </p>
                <button className="link" onClick={() => choose('future')}>
                  연금 같은 장기 계획은 미래 가정으로 보기
                </button>
              </div>
            )}
            {!risk &&
              plan.detail &&
              !plan.future &&
              years !== plan.detail.years && (
                <p className="periodNotice">
                  가상 과거는 {years}년으로 계산합니다. 상세 가정{' '}
                  {plan.detail.years}년은 미래 모드에서 유지됩니다.
                </p>
              )}
            {detail && rows.some((r) => r.value >= 1e15 || r.cost >= 1e15) && (
              <p className="periodNotice">
                큰 금액은 반올림해 표시합니다. 1경은 10,000조입니다. 원 단위
                내역은 거래 원장의 매수 금액을 확인하세요.
              </p>
            )}
            {risk && (
              <div className="monthBack">
                <button className="link" onClick={() => page(false)}>
                  평가액으로 돌아가기
                </button>
                <span>가상 포트폴리오 · 원화 월말 낙폭</span>
              </div>
            )}
            <h1 className="sr">{risk ? '하락 분석' : '장기투자 시뮬레이터'}</h1>
            <article className="surface">
              <Chart
                key={JSON.stringify(plan) + risk}
                rows={rows}
                risk={risk}
                guide={guide}
                filled={filled?.months}
                scenarios={scenarios}
                usd={usd}
                setUsd={setUsd}
              />
              {risk ? (
                <div className="stats" aria-label="전체 투자 기간 요약">
                  <div>
                    <span>최대 하락률</span>
                    <b className="negative">{pct(worst?.low.drop ?? 0)}</b>
                  </div>
                  <div>
                    <span>하락 사건</span>
                    <b>{events.length}건</b>
                  </div>
                  <div>
                    <span>미회복</span>
                    <b>{events.filter((e) => !e.recovered).length}건</b>
                  </div>
                </div>
              ) : (
                <Outcome
                  stack={(usd ? last.usd : last.value) >= 1e10}
                  paid={usd ? '$' + fmt(last.usdPaid) : fmt(last.paid) + '원'}
                  value={usd ? '$' + fmt(last.usd) : fmt(last.value) + '원'}
                  valueNote={
                    plan.future && !detail
                      ? '배당 제외 · 가격 변화만 반영'
                      : '재투자 순배당 ' +
                        (usd
                          ? '$' + fmt(last.usdDiv)
                          : fmt(last.netDiv) + '원') +
                        ' 포함'
                  }
                  final={
                    usd && 'amount' in final
                      ? { ...final, note: '원화 기준 · ' + final.note }
                      : final
                  }
                >
                  <button className="bare drop" onClick={() => page(true)}>
                    <span>
                      <ArrowDownRight />
                      {usd ? '원화 낙폭' : '최대 하락률'}
                      <ChevronRight />
                    </span>
                    <b className="negative">{pct(worst?.low.drop ?? 0)}</b>
                    <small>고점 대비 · 월말 기준</small>
                  </button>
                </Outcome>
              )}
            </article>
            {!risk && plan.future && (
              <Scenarios
                list={scenarios}
                spread={spread}
                setSpread={setSpread}
                usd={usd}
              />
            )}
            {!risk && plan.future && (
              <section className="pensionPrompt surface">
                <span>
                  위 금액은 일반계좌 기준입니다. 연금저축에 넣으면 세금과 받는
                  방식이 달라집니다.
                </span>
                <button
                  onClick={() => {
                    setPensionPlan({
                      initial: plan.initial,
                      monthly: plan.monthly,
                      years,
                      growth: detail ? null : plan.rate,
                      names: plan.holdings.map((h) => h.id).join(', '),
                    })
                    go('#pension')
                  }}
                >
                  연금저축으로 계산하기
                  <ChevronRight size={16} />
                </button>
              </section>
            )}
            {risk ? (
              <section className="events surface">
                <h2>낙폭이 컸던 구간</h2>
                <p>
                  가상 경로 · 원화 월말 기준 · 고점부터 회복까지 한 건으로 집계
                </p>
                {events.length === 0 ? (
                  <p>이 경로에는 하락 구간이 없습니다.</p>
                ) : (
                  <table>
                    <thead>
                      <tr>
                        <th>고점</th>
                        <th>저점</th>
                        <th>낙폭</th>
                        <th>고점부터 회복</th>
                      </tr>
                    </thead>
                    <tbody>
                      {events.map((e) => (
                        <tr key={e.start.month}>
                          <td>{e.start.label}</td>
                          <td>{e.low.label}</td>
                          <td className="negative">{pct(e.low.drop)}</td>
                          <td>
                            {e.recovered
                              ? e.recovered.month - e.start.month + '개월'
                              : '미회복'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
            ) : (
              <Report
                key={JSON.stringify(plan)}
                result={result}
                openLedger={() => open('거래 원장')}
                plan={plan}
                help={guide}
              />
            )}
            <footer>
              <span>
                {plan.future
                  ? '직접 설정한 가정이며 미래 수익을 예측하거나 보장하지 않습니다.'
                  : '가상 데이터 · 실제 투자 성과 및 세액과 다릅니다.'}
              </span>
              <div>
                {!risk && (
                  <button onClick={() => open('거래 원장')}>거래 원장</button>
                )}
                <button onClick={() => open('월별 내역')}>월별 내역</button>
                <button onClick={guide}>계산 기준</button>
              </div>
            </footer>
          </main>
        </>
      )}
      {overlay &&
        (!daily ||
          overlay === '저장한 조건' ||
          overlay === '공개 베타 안내') && (
          <Sheet title={overlay} dismiss={() => open(null)}>
            {overlay === '공개 베타 안내' ? (
              <BetaNotice />
            ) : overlay === '테마 선정 기준' ? (
              <ThemeCriteria />
            ) : overlay === '투자 조건' ? (
              <Editor
                plan={explore && draftFund ? themePlan(draftFund, plan) : plan}
                apply={apply}
              />
            ) : overlay === '저장한 조건' ? (
              <Saved
                plans={plans}
                choose={apply}
                remove={(p) => save(plans.filter((v) => v !== p))}
              />
            ) : overlay === '거래 원장' ? (
              <Ledger result={result} plan={plan} />
            ) : overlay === '월별 내역' ? (
              <History rows={rows} risk={risk} />
            ) : (
              <Notes plan={plan} />
            )}
          </Sheet>
        )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
