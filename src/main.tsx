import { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowDownRight,
  Bookmark,
  ChartNoAxesCombined,
  Check,
  ChevronRight,
  CircleHelp,
  FlaskConical,
  Share2,
  Database,
  ListChecks,
} from 'lucide-react'
import {
  starter,
  accountOf,
  cutAt,
  isKorean,
  label,
  someKorean,
  twinOf,
  themePlan,
  hasPast,
  detailOf,
  fxLabel,
  yearsOf,
  episodes,
  fmt,
  pct,
  simulate,
  type Plan,
  type Row,
} from './demo'
import { Editor, SymbolIcon } from './Editor'
import { Saved } from './SavedList'
import { KeepBar } from './KeepBar'
import { useSaved } from './useSaved'
import { ShareSheet } from './ShareSheet'
import { readShare, type Shared, type ShareKind } from './share'
import { maxPlans, type Kind, type Plans } from './keep'
import { Notes, Report, Ledger } from './Statement'
import { Chart } from './Chart'
import { FeedbackLine, FeedbackSheet } from './Feedback'
import { isCommon, Sheet, type Overlay } from './Sheet'
import { SetupButton } from './SetupButton'
import type { loadMarket } from './marketSource'
import { type FundTicker, findFund } from './themeCatalog'
import { Accounts } from './AccountView'
import { beginPension, PensionView, type PensionCarry } from './PensionView'
import { example as pensionExample } from './pension'
import { beginFire, FireView } from './FireView'
import { example as fireExample } from './fire'
import { LifeView } from './LifeView'
import { example as lifeExample, maxEvents, type LifeEvent } from './life'
import { isPension, splitLife, withPension } from './links'
import { SplitView } from './SplitView'
import { example as splitExample, type Share } from './split'
import { HarvestView } from './HarvestView'
import { example as harvestExample } from './harvest'
import { GoalView } from './GoalView'
import { example as goalExample } from './goal'
import { DividendView } from './DividendView'
import { example as dividendExample } from './dividend'
import { isFirstVisit, rememberVisit, Welcome, type Answer } from './Welcome'
import { PortfolioView } from './PortfolioView'
import { begin } from './portfolio'
import { Daily } from './Daily'
import { Themes, ThemeCriteria } from './Themes'
import { BetaNotice } from './BetaNotice'
import { Scenarios, useScenarios } from './Scenarios'
import { periodName } from './period'
import { Rolling } from './Rolling'
import { saleName, saleNote } from './sale'
import { ModeBar, Outcome, type Final, type Mode } from './Flow'
import { Wordmark } from './BirdBrand'
import './style.css'
import './bird.css'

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
const screenOf = (kind: ShareKind) => (kind === 'plan' ? '' : '#' + kind)
/** Conditions leave the address once read, so they do not stay in history. */
function settle(kind: ShareKind) {
  history.replaceState(null, '', location.pathname + screenOf(kind))
  return screenOf(kind)
}

function App() {
  // What a shared link brought in, or its screen when it could not be read.
  const [came, receive] = useState(() => readShare(location.hash))
  const [plan, update] = useState(
    came?.kind === 'plan' && came.plan ? came.plan : starter,
  )
  const [route, setRoute] = useState(() =>
    came ? screenOf(came.kind) : location.hash,
  )
  const [sharing, share] = useState<Shared | null>(null)
  const pension = route === '#pension'
  const fire = route === '#fire'
  const life = route === '#life'
  const split = route === '#split'
  const harvest = route === '#harvest'
  const goal = route === '#goal'
  const dividend = route === '#dividend'
  const accounts =
    route === '#accounts' ||
    pension ||
    fire ||
    life ||
    split ||
    harvest ||
    goal ||
    dividend
  const portfolio = route === '#portfolio'
  const drawdown = route === '#risk'
  const daily = route === '#daily' || drawdown
  const explore = route.startsWith('#themes')
  // A ticker chosen in the theme catalog, preselected when daily data has it.
  const [focus, setFocus] = useState<string | null>(null)
  // The monthly plan handed to the daily view, so amounts are not retyped.
  const [carry, setCarry] = useState<Plan | null>(null)
  const [pensionCarry, setPensionCarry] = useState<PensionCarry | null>(null)
  // What another screen just handed to a retirement plan.
  const [notes, note] = useState<{ fire?: string; life?: string }>({})
  // Plans stay for this visit, so other screens can be opened in between.
  const [work, setWork] = useState<
    Omit<Plans, 'portfolio'> & { portfolio: Plans['portfolio'] | null }
  >({
    fire: fireExample,
    life: lifeExample,
    portfolio: null,
    pension: pensionExample,
    split: splitExample,
    harvest: harvestExample,
    goal: goalExample,
    dividend: dividendExample,
    ...(came?.plan && came.kind !== 'plan' && { [came.kind]: came.plan }),
  })
  const studio = work.portfolio ?? begin(plan)
  // The saved entry each screen was opened from or last saved to.
  const [linked, link] = useState<Partial<Record<Kind, string>>>({})
  const change =
    <K extends Kind>(kind: K) =>
    (next: Plans[K]) =>
      setWork((w) => ({ ...w, [kind]: next }))
  const start = <K extends Kind>(kind: K, next: Plans[K], id?: string) => {
    change(kind)(next)
    link((all) => ({ ...all, [kind]: id }))
    note((all) => ({ ...all, [kind]: undefined }))
    if (kind === 'pension') setPensionCarry(null)
    receive(null)
  }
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
  const go = (hash: string) => {
    location.hash = hash
    setRoute(hash)
    open(null)
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    if (came) settle(came.kind)
    const onChange = () => {
      if (location.hash === '#main') return
      const next = readShare(location.hash)
      if (next) {
        // Pasted into a tab that was already open.
        if (next.kind === 'plan') next.plan && update(next.plan)
        else if (next.plan) start(next.kind, next.plan)
        receive(next)
        setRoute(settle(next.kind))
      } else setRoute(location.hash)
      toggle(false)
      open(null)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  const [overlay, open] = useState<Overlay | null>(() =>
    !came && isFirstVisit() ? '무엇이 궁금하세요?' : null,
  )
  const [risk, toggle] = useState(false)
  const [usd, setUsd] = useState(false)
  const store = useSaved()
  const { plans, error, fail, save } = store
  const detail = detailOf(plan)
  const years = yearsOf(plan)
  const result = useMemo(() => simulate(plan), [plan])
  const { rows, filled } = result
  // Months from the start to look at; 0 is the end of the plan.
  const [span, setSpan] = useState(0)
  const cut = span && span < rows.length - 1 ? span : 0
  const view = useMemo(
    () => (cut ? cutAt(result, plan, cut) : result),
    [result, plan, cut],
  )
  const when = cut ? periodName(cut) : ''
  const events = useMemo(() => episodes(rows), [rows])
  const [spread, setSpread] = useState(2)
  const scenarios = useScenarios(plan, rows, spread)
  const last = view.rows.at(-1)!
  const stored = plans.find((p) => JSON.stringify(plan) === JSON.stringify(p))
  // Only the rate moves; a saved plan then shows that it has changed.
  const takeRate = (kind: 'fire' | 'life', growth: number, from: string) => {
    const old = work[kind].growth
    if (kind === 'fire') change('fire')({ ...work.fire, growth })
    else change('life')({ ...work.life, growth })
    note({
      ...notes,
      [kind]: `${from}의 수익률을 가져와 모으는 동안 연 수익률을 ${old}%에서 ${growth}%로 바꿨습니다. 나이와 금액은 그대로이니 내 조건인지 확인해 주세요.`,
    })
    go('#' + kind)
  }
  const canJoin =
    work.life.events.length < maxEvents || work.life.events.some(isPension)
  const join = (event: Omit<LifeEvent, 'id'>) => {
    const next = withPension(work.life, event)
    if (!next) return
    change('life')(next)
    note({
      ...notes,
      life: `연금저축에서 ${event.age}세부터 ${event.years}년 동안 받는 월 ${fmt(event.amount)}만원을 넣었습니다. 연금 등 월 수입과 따로 더하니 겹치지 않는지 확인해 주세요. 연금저축에 넣는 돈은 월 투자에 들어 있지 않습니다.`,
    })
    go('#life')
  }
  const follow = (p: Share, name: string) => {
    const { plan: next, event } = splitLife(
      work.split,
      p,
      work.life,
      work.life === lifeExample,
    )
    if (!next) return
    change('life')(next)
    note({
      ...notes,
      life: `계좌 나눠 담기 ${name}를 가져왔습니다. 월 투자는 연금저축으로 가는 돈을 뺀 ${fmt(next.monthly)}만원입니다. ${event ? `연금저축은 ${event.age}세부터 ${event.years}년 동안 받는 월 ${fmt(event.amount)}만원으로 넣었습니다. ` : ''}모아 둔 투자금, 은퇴 나이, 쓸 돈은 그대로이니 내 조건인지 확인해 주세요. ISA의 세금 혜택과 돌려받은 세금은 여기에 넣지 않습니다.`,
    })
    go('#life')
  }
  const close = () => {
    if (overlay === '무엇이 궁금하세요?') rememberVisit()
    open(null)
  }
  const answer = (to: Answer) => {
    rememberVisit()
    if ('plan' in to) apply(to.plan)
    else if ('studio' in to) {
      // A comparison already being worked on is not replaced.
      if (!work.portfolio) start('portfolio', to.studio)
      go('#portfolio')
    } else go(to.hash)
  }
  const show = (next: Shared) => {
    share(next)
    open('결과 공유')
  }
  const news = (kind: ShareKind) =>
    came?.kind !== kind
      ? undefined
      : came.plan
        ? '공유받은 조건입니다. 여기서 고쳐도 보낸 사람의 계획은 바뀌지 않습니다. 계속 쓰려면 저장하세요.'
        : '공유 링크를 읽을 수 없어 예시를 보여 드립니다. 주소가 중간에 잘리지 않았는지 보낸 사람에게 확인해 주세요.'
  const total = plans.length + store.keeps.length
  const bar = (kind: Kind, now: Plans[Kind]) => (
    <KeepBar
      key={kind}
      kind={kind}
      plan={now}
      store={store}
      linked={linked[kind]}
      link={(id) => link((all) => ({ ...all, [kind]: id }))}
      list={() => open('저장한 조건')}
      share={() => show({ kind, plan: now } as Shared)}
      note={
        news(kind) ??
        (kind === 'portfolio' && !work.portfolio && someKorean(plan)
          ? `${plan.holdings
              .map((h) => h.id)
              .filter(isKorean)
              .map((id) => `${label(id)} 대신 ${twinOf(id)}`)
              .join(
                ', ',
              )}로 비교합니다. 따르는 지수는 같고, 세금은 미국 상장 ETF를 일반계좌에 담은 기준입니다.`
          : undefined)
      }
    />
  )
  const edit = () => open('투자 조건')
  const guide = () => open('계산 기준')
  const apply = (next: Plan) => {
    if (daily || explore || accounts || portfolio) page(false)
    update(next)
    // New conditions are first seen at their own end.
    setSpan(0)
    receive(null)
    open(null)
    fail('')
    window.scrollTo(0, 0)
  }
  const page = (v: boolean) => {
    if (daily || explore || accounts || portfolio) {
      go('')
    }
    toggle(v)
    window.scrollTo(0, 0)
  }
  const worst = events[0]
  const deepest = Math.min(...view.rows.map((r) => r.drop))
  const rolling = (value: number, sign = '', unit = '원') => (
    <>
      {sign}
      <Rolling key={sign} value={value} stamp={view} format={fmt} />
      {unit}
    </>
  )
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
          amount: rolling(last.takeHome),
          note: saleNote(plan, last),
        }
      : {
          reason: view.assessment.reason,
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
            <button aria-pressed={accounts} onClick={() => go('#fire')}>
              목표·세금
            </button>
            <button
              className="savedNav"
              aria-label={'저장한 조건' + (total ? ' ' + total : '')}
              onClick={() => open('저장한 조건')}
            >
              <Bookmark size={17} aria-hidden="true" />
              <span>저장한 조건</span> {total > 0 && <small>{total}</small>}
            </button>
          </nav>
          <div className="tools">
            {accounts || portfolio ? (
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
              (daily || explore || accounts || portfolio ? route : '')
            }
          >
            새 주소에서 열기
          </a>{' '}
          이 주소에 저장한 조건은 여기서 계속 사용할 수 있어요. 새 주소와는
          동기화되지 않아요. 옮기려면 저장한 조건에서 파일로 내보내 주세요.
        </aside>
      )}
      {portfolio ? (
        <PortfolioView
          bar={bar('portfolio', studio)}
          s={studio}
          set={change('portfolio')}
          reset={() => start('portfolio', begin(plan))}
          back={() => page(false)}
          use={takeRate}
        />
      ) : fire ? (
        <FireView
          bar={bar('fire', work.fire)}
          p={work.fire}
          set={change('fire')}
          reset={() => start('fire', fireExample)}
          note={notes.fire}
          go={go}
          plan={(p) => {
            // Events already typed in stay; the example's do not.
            const events =
              work.life === lifeExample
                ? []
                : work.life.events.filter((e) => e.age >= p.age)
            start('life', { ...p, events })
            go('#life')
          }}
        />
      ) : life ? (
        <LifeView
          note={notes.life}
          bar={bar('life', work.life)}
          p={work.life}
          set={change('life')}
          reset={() => start('life', lifeExample)}
          go={go}
        />
      ) : split ? (
        <SplitView
          bar={bar('split', work.split)}
          s={work.split}
          set={change('split')}
          reset={() => start('split', splitExample)}
          join={canJoin || work.life === lifeExample ? follow : null}
          go={go}
        />
      ) : harvest ? (
        <HarvestView
          bar={bar('harvest', work.harvest)}
          p={work.harvest}
          set={change('harvest')}
          reset={() => start('harvest', harvestExample)}
          go={go}
        />
      ) : goal ? (
        <GoalView
          bar={bar('goal', work.goal)}
          p={work.goal}
          set={change('goal')}
          reset={() => start('goal', goalExample)}
          go={go}
          plan={() => {
            const { goal: _, value, ...rest } = work.goal
            change('fire')({ ...work.fire, ...rest, initial: value })
            note({
              ...notes,
              fire: '1억 모으기에서 나이, 모아 둔 돈, 월 투자금과 수익률을 가져왔습니다. 자유로워진 뒤의 쓸 돈과 연금은 내 조건인지 확인해 주세요.',
            })
            go('#fire')
          }}
        />
      ) : dividend ? (
        <DividendView
          bar={bar('dividend', work.dividend)}
          p={work.dividend}
          set={change('dividend')}
          reset={() => start('dividend', dividendExample)}
          go={go}
        />
      ) : pension ? (
        <PensionView
          bar={bar('pension', work.pension)}
          p={work.pension}
          set={change('pension')}
          reset={() => start('pension', pensionExample)}
          carry={pensionCarry}
          join={canJoin ? join : null}
          go={go}
        />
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
                        {label(h.id)} <small>{h.weight}%</small>
                      </span>
                    ))}
                  </span>
                  <span className="terms">
                    {someKorean(plan) && (
                      <>
                        {accountOf(plan)} <i />{' '}
                      </>
                    )}
                    {detail
                      ? '상세 · '
                      : plan.future && '연 ' + plan.rate + '% 가정 · '}
                    {years}년 <i /> 초기 {fmt(plan.initial)}만원 <i /> 매월{' '}
                    {fmt(plan.monthly)}만원
                  </span>
                </span>
                <span className="sr">투자 조건 수정</span>
              </button>
              <SetupButton edit={edit} />
              <button
                className="save"
                aria-label={stored ? '저장 취소' : '조건 저장'}
                aria-pressed={!!stored}
                onClick={() =>
                  stored
                    ? save(plans.filter((p) => p !== stored))
                    : plans.length >= maxPlans
                      ? fail(
                          maxPlans +
                            '개까지 저장할 수 있습니다. 저장한 조건에서 하나를 삭제해 주세요.',
                        )
                      : save([plan, ...plans])
                }
              >
                {stored ? <Check size={17} /> : <Bookmark size={17} />}
                <span>{stored ? '저장됨' : '저장'}</span>
              </button>
              <button
                className="planShare"
                onClick={() => show({ kind: 'plan', plan })}
              >
                <Share2 size={17} />
                공유
              </button>
              <button className="planCompare" onClick={() => go('#portfolio')}>
                <ChartNoAxesCombined size={17} />
                <span>
                  <i>다른 구성과 </i>비교
                </span>
              </button>
            </section>
            {error && <p role="alert">{error}</p>}
            {news('plan') && (
              <p className="periodNotice" role="status">
                {news('plan')}
              </p>
            )}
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
                          {label(id)} {r.price}% / {r.dividend}%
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
                key={String(risk)}
                span={span}
                setSpan={setSpan}
                saleName={saleName(plan)}
                rows={rows}
                risk={risk}
                guide={guide}
                filled={filled?.months}
                note={
                  filled && (
                    <div className="fillNotice">
                      <p>
                        <b>
                          과거 자료가 부족해 앞쪽 {filled.months / 12}년은 자체
                          생성했습니다.
                        </b>{' '}
                        {filled.from.slice(0, 7).replace('-', '.')}–
                        {filled.until.slice(0, 7).replace('-', '.')} 구간은 모든
                        종목이 연 {filled.rate}%(배당 제외)로 일정하게 오른다고
                        가정해 하락장이 없습니다. 최근 10년도 평균은 같은 연{' '}
                        {filled.rate}
                        %이며 오르내림만 더한 가상 경로입니다.
                      </p>
                      <button className="link" onClick={() => choose('future')}>
                        연금 같은 장기 계획은 미래 가정으로 보기
                      </button>
                    </div>
                  )
                }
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
                  when={when}
                  saleName={saleName(plan)}
                  paid={
                    usd ? rolling(last.usdPaid, '$', '') : rolling(last.paid)
                  }
                  value={usd ? rolling(last.usd, '$', '') : rolling(last.value)}
                  valueNote={
                    plan.future && !detail
                      ? '배당 제외 · 가격 변화만 반영'
                      : (someKorean(plan)
                          ? '재투자 분배금 '
                          : '재투자 순배당 ') +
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
                    <b className="negative">{pct(deepest)}</b>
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
                months={last.month}
              />
            )}
            {!risk && plan.future && (
              <section className="pensionPrompt surface">
                <span>
                  이 조건으로 일을 그만둘 수 있는 날을 찾거나, 연금저축에 넣었을
                  때의 세금과 연금을 볼 수 있습니다. 위 금액은 {accountOf(plan)}{' '}
                  기준입니다.
                </span>
                <button
                  onClick={() => {
                    const carry = {
                      initial: plan.initial,
                      monthly: plan.monthly,
                      growth: detail ? null : plan.rate,
                    }
                    start('fire', beginFire(carry))
                    note({
                      ...notes,
                      fire: `투자 조건의 금액${detail ? '' : '과 수익률'}을 가져왔습니다. 나이와 쓸 돈은 예시이니 내 조건으로 바꿔 주세요.`,
                    })
                    go('#fire')
                  }}
                >
                  경제적 자유 달성일 보기
                  <ChevronRight size={16} />
                </button>
                <button
                  onClick={() => {
                    const carry = {
                      initial: plan.initial,
                      monthly: plan.monthly,
                      years,
                      growth: detail ? null : plan.rate,
                      names: plan.holdings.map((h) => label(h.id)).join(', '),
                    }
                    start('pension', beginPension(carry))
                    setPensionCarry(carry)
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
                result={view}
                when={when}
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
                <button onClick={() => open('무엇이 궁금하세요?')}>
                  많이 찾는 질문
                </button>
                <button onClick={() => show({ kind: 'plan', plan })}>
                  결과 공유
                </button>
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
      <FeedbackLine open={() => open('의견 보내기')} />
      {overlay && (!daily || isCommon(overlay)) && (
        <Sheet key={overlay} title={overlay} dismiss={close}>
          {overlay === '공개 베타 안내' ? (
            <BetaNotice
              ask={() => open('무엇이 궁금하세요?')}
              write={() => open('의견 보내기')}
            />
          ) : overlay === '의견 보내기' ? (
            <FeedbackSheet route={route} />
          ) : overlay === '무엇이 궁금하세요?' ? (
            <Welcome answer={answer} skip={close} />
          ) : overlay === '결과 공유' && sharing ? (
            <ShareSheet shared={sharing} />
          ) : overlay === '테마 선정 기준' ? (
            <ThemeCriteria />
          ) : overlay === '투자 조건' ? (
            <Editor
              plan={explore && draftFund ? themePlan(draftFund, plan) : plan}
              apply={apply}
            />
          ) : overlay === '저장한 조건' ? (
            <Saved
              store={store}
              choose={apply}
              open={(k) => {
                start(k.kind, k.plan, k.id)
                fail('')
                go('#' + k.kind)
              }}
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
