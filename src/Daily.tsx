import { TaxFields } from './TaxFields'
import { download } from './download'
import { Settlement } from './Statement'
import { policy } from './tax'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowDownRight,
  CalendarDays,
  ChevronDown,
  ListOrdered,
  Upload,
} from 'lucide-react'
import { Chart } from './Chart'
import { isCommon, Sheet, type Overlay } from './Sheet'
import { SetupButton } from './SetupButton'
import {
  capWeight,
  detailOf,
  yearsOf,
  fmt,
  pct,
  signed,
  label,
  type Plan,
  type Row,
} from './demo'
import { periodName, rowAfter } from './period'
import {
  coverage,
  monthNumber,
  shift,
  type Strategy,
  type backtest,
} from './market'
import { ModeBar, Outcome, type Mode } from './Flow'
import { Drawdown } from './RiskView'
import { loadMarket, range } from './marketSource'
import { findFund } from './themeCatalog'
type Source = Awaited<ReturnType<typeof loadMarket>>
type Result = ReturnType<typeof backtest>
const won = (v: number) => fmt(v) + '원'
const gain = (v: number) => signed(Math.round(v)) + won(Math.abs(v))
function Conditions({
  source,
  plan,
  apply,
}: {
  source: Source
  plan: Strategy
  apply: (p: Strategy) => void
}) {
  const [draft, setDraft] = useState(plan)
  const [capped, note] = useState('')
  // Any other edit makes an earlier capping note stale.
  const set = (next: Strategy) => {
    note('')
    setDraft(next)
  }
  const ids = Object.keys(draft.weights)
  const { market } = source
  const period = coverage(market, ids)
  const total = Object.values(draft.weights).reduce((n, v) => n + v, 0)
  // The conditions are unchanged; only the message names the field to fix.
  const odd = ids.find(
    (id) => !Number.isInteger(draft.weights[id]) || draft.weights[id] <= 0,
  )
  const amounts = [draft.initial, draft.monthly]
  const issue =
    total !== 100 ||
    Object.values(draft.weights).some((v) => !Number.isInteger(v) || v <= 0)
      ? odd
        ? `${odd} 비중을 1 이상의 정수로 입력해 주세요.`
        : `비중 합계가 ${total}%입니다. ${100 - total}%를 더 배분해 주세요.`
      : !amounts.every((n) => Number.isSafeInteger(n) && n >= 0 && n <= 1e9) ||
          draft.initial + draft.monthly <= 0
        ? amounts.every((n) => n === 0)
          ? '초기 투자금과 월 적립금이 모두 0원입니다. 한 곳 이상에 금액을 넣어 주세요.'
          : '투자금은 각각 0~100,000만원의 만원 단위 정수로 입력해 주세요.'
        : draft.start >= draft.end
          ? '시작 월을 종료 월보다 앞으로 정해 주세요.'
          : draft.start < period.start || draft.end > period.end
            ? `선택한 종목의 공통 기간 ${period.start} – ${period.end} 안에서 골라 주세요.`
            : monthNumber(draft.end) - monthNumber(draft.start) > 360
              ? `최대 30년입니다. 시작 월을 ${shift(draft.end, -360)} 이후로 정해 주세요.`
              : ''
  function choose(id: string) {
    const next = ids.includes(id) ? ids.filter((v) => v !== id) : [...ids, id]
    if (!next.length || next.length > 5) return
    const weights = Object.fromEntries(
      next.map((v, i) => [
        v,
        Math.floor(100 / next.length) + (i < 100 % next.length ? 1 : 0),
      ]),
    )
    const bounds = coverage(market, next)
    set({
      ...draft,
      weights,
      ...(draft.start < bounds.start || draft.end > bounds.end
        ? range(market, next)
        : {}),
    })
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!issue) apply(draft)
      }}
    >
      <div className="editor marketEditor">
        <p className="hint">
          {source.example ? '가상 주가 예시' : '개인 자료'} · 일반계좌 · 종목
          변경 시 균등 배분
        </p>
        <h3>
          종목 선택 <small>{ids.length} / 5</small>
        </h3>
        <div className="choices">
          {Object.keys(market.instruments).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => choose(id)}
              aria-pressed={ids.includes(id)}
              disabled={ids.includes(id) ? ids.length === 1 : ids.length === 5}
            >
              {id}
            </button>
          ))}
        </div>
        {ids.map((id) => (
          <label className="allocation" key={id}>
            {id}
            <span className="number">
              <input
                aria-label={id + ' 비중'}
                type="number"
                step="1"
                required
                min="1"
                max={capWeight(
                  100,
                  ids.filter((v) => v !== id).map((v) => draft.weights[v]),
                )}
                value={
                  Number.isFinite(draft.weights[id]) ? draft.weights[id] : ''
                }
                onChange={(e) => {
                  const typed = e.target.valueAsNumber
                  const weight = capWeight(
                    typed,
                    ids.filter((v) => v !== id).map((v) => draft.weights[v]),
                  )
                  set({
                    ...draft,
                    weights: { ...draft.weights, [id]: weight },
                  })
                  if (weight < typed)
                    note(
                      `합계가 100%를 넘지 않도록 ${id} 비중을 ${weight}%로 맞췄습니다.`,
                    )
                }}
              />
              %
            </span>
          </label>
        ))}
        <p className="hint capNote" aria-live="polite">
          {capped}
        </p>
        <div className="pair">
          {(['initial', 'monthly'] as const).map((key, i) => (
            <label key={key}>
              {i ? '월 적립금' : '초기 투자금'}
              <span className="number">
                <input
                  type="number"
                  step="1"
                  required
                  min={0}
                  max={100000}
                  value={Number.isFinite(draft[key]) ? draft[key] / 10000 : ''}
                  onChange={(e) =>
                    set({ ...draft, [key]: e.target.valueAsNumber * 10000 })
                  }
                />
                만원
              </span>
            </label>
          ))}
        </div>
        <h3>공통 투자 기간</h3>
        <p className="hint">
          {period.start} – {period.end} · 종료가 확인된 월까지만 사용합니다.
        </p>
        <div className="choices">
          {[1, 5, 10, 30].map((y) => (
            <button
              type="button"
              key={y}
              disabled={
                y < 30 &&
                monthNumber(period.end) - monthNumber(period.start) < y * 12
              }
              onClick={() => set({ ...draft, ...range(market, ids, y * 12) })}
            >
              {y === 30 ? '전체 · 최대 30년' : y + '년'}
            </button>
          ))}
        </div>
        {(['start', 'end'] as const).map((key, i) => (
          <label key={key}>
            {i ? '종료 월' : '시작 월'}
            <input
              type="month"
              className="monthInput"
              required
              min={period.start}
              max={period.end}
              value={draft[key]}
              onChange={(e) => set({ ...draft, [key]: e.target.value })}
            />
          </label>
        ))}
        <label>
          환율
          <select
            value={Number(draft.fixed)}
            onChange={(e) => set({ ...draft, fixed: e.target.value === '1' })}
          >
            <option value="0">
              {source.fed ? '미국 연준 H.10' : '파일에 포함된 환율'} · 최대 4일
              이월
            </option>
            <option value="1">1달러당 1,400원 고정</option>
          </select>
        </label>
        {source.example ? (
          <TaxFields
            daily
            choice={draft}
            change={(v) => set({ ...draft, ...v })}
          />
        ) : (
          <p className="hint">
            개인 자료에는 상품 과세 유형과 세무상 결제 환율 증빙이 없어 매도세를
            추정하지 않습니다.
          </p>
        )}
        <p className="hint">
          월 마지막 관측 거래일에 소수점 매수합니다. 일반 배당 원천세 15% 가정,
          지급일 미상 시 배당락일에 재투자합니다.
        </p>
      </div>
      <div className="actions">
        {issue && <p role="alert">{issue}</p>}
        <button type="submit" className="primary" disabled={!!issue}>
          분석 적용
        </button>
      </div>
    </form>
  )
}
function Journal({ result }: { result: Result }) {
  const [month, select] = useState(result.last.slice(0, 7))
  const months = Array.from(
    new Set(result.rows.map((r) => r.date.slice(0, 7))),
  ).reverse()
  const entries = result.ledger.filter((e) => e.date.startsWith(month))
  return (
    <>
      <div className="ledgerNav">
        <select
          aria-label="거래 월"
          value={month}
          onChange={(e) => select(e.target.value)}
        >
          {months.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </div>
      <div className="notes ledger" key={month}>
        <p>거래 {entries.length}건 · 당일 원화 취득원가 기준</p>
        {entries.map((e, i) => (
          <details key={i} className="trade">
            <summary>
              {e.date.slice(5)} · {e.id}{' '}
              {e.kind === 'buy'
                ? '매수'
                : e.kind === 'split'
                  ? '분할'
                  : '재투자'}
              <b>{won(Number(e.amount))}</b>
              <ChevronDown size={16} />
            </summary>
            <div className="breakdown">
              {e.exDate && (
                <div>
                  배당락일<b>{e.exDate}</b>
                </div>
              )}
              {e.grossUsd && (
                <div>
                  세전 배당<b>${Number(e.grossUsd).toFixed(6)}</b>
                </div>
              )}
              {e.withheldUsd && (
                <div>
                  원천세 가정<b>${Number(e.withheldUsd).toFixed(6)}</b>
                </div>
              )}
              {e.ratio && (
                <div>
                  분할 배수<b>{e.ratio}</b>
                </div>
              )}
              <div>
                환율 · {result.carried[e.date] ?? e.date}
                <b>{e.fx}원</b>
              </div>
              <div>
                종가<b>${Number(e.price).toFixed(6)}</b>
              </div>
              <div>
                거래 후 수량<b>{Number(e.shares).toFixed(8)}주</b>
              </div>
              <div>
                누적 종목 원가<b>{won(Number(e.cost))}</b>
              </div>
            </div>
          </details>
        ))}
        <h3>거래일별 잔액</h3>
        <table>
          <thead>
            <tr>
              <th>일자</th>
              <th>원금</th>
              <th>평가액</th>
            </tr>
          </thead>
          <tbody>
            {result.rows
              .filter((r) => r.date.startsWith(month))
              .map((r) => (
                <tr key={r.date}>
                  <td>{r.date.slice(5)}</td>
                  <td>{won(r.paid)}</td>
                  <td>{won(r.value)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

function sampleFile(m: Source['market']) {
  const instrument = m.instruments.LVA
  download(
    'longviewbird-example.json',
    new Blob(
      [
        JSON.stringify({
          ...m,
          fx: undefined,
          source: '가상 주가 예시',
          instruments: { LVA: instrument },
        }),
      ],
      { type: 'application/json' },
    ),
  )
}
function Notes({ source, result }: { source: Source; result: Result }) {
  const { market } = source
  return (
    <div className="notes">
      <h3>{source.example ? '가상 주가와 과거 환율' : '개인 파일 분석'}</h3>
      <p>
        {market.source} · 자료 기준 {market.asOf}. 실시간 시세는 제공하지
        않습니다.
      </p>
      {source.example && (
        <p>
          LVA·LVB·LVC는 가상 종목입니다. 연준의 환율 관측일을 예시 거래일로
          사용합니다. 실제 미국 거래소 달력이나 실제 투자 성과와 다릅니다.
        </p>
      )}
      {source.local && market.source.startsWith('Yahoo') && (
        <p>
          저장된 Yahoo 일봉의 분할보정 종가·배당을 당시 주식 단위로
          복원했습니다. 개별 종목의 전략·상품 구조는 변할 수 있고 현재 생존한
          종목 위주입니다. SMH는 현 상품 설정일부터, ARKX는 운용전략 변경 전후를
          포함할 수 있습니다.
        </p>
      )}
      <h3>장기투자 계산</h3>
      <p>
        시작 월 마지막 거래일에 초기 투자하고 다음 달부터 월 마지막 거래일에
        적립합니다. 원종가를 사용하고 분할을 먼저 반영합니다. 수정종가는 중복
        과세·이중 수익 반영을 피하기 위해 매수가로 사용하지 않습니다. 소수점
        매수, 수수료·환전 비용 0원, 매도 리밸런싱 없음, 매매일과 결제일 동일
        가정입니다.
      </p>
      <p>
        배당락 직전 보유분의 일반 배당에서 15%를 차감하고 지급일 종가에
        재투자합니다. 지급일이 없는 {result.assumed}건은 배당락일에 재투자한
        가정입니다. 종료 후 지급 예정 {result.pending}건은 제외합니다. 세전
        평가액은 배당 전액을 재투자해 따로 계산합니다.
      </p>
      <h3>세후 추정 · {policy.version}</h3>
      <p>
        가상 종목에 한해 투자 조건에서 모든 가정을 확인하면 매도세를 추정합니다.
        개인 자료는 실제 과세 유형, 배당 귀속일과 결제 환율을 검증할 수
        없습니다.
      </p>
      <p>
        {policy.assumptions.join(' · ')}. 원천세를 뺀 순배당은 취득원가에
        포함합니다. 원화 양도손익을 합산한 후 250만원까지 한 번 공제하고 국세
        20%와 지방세 2%를 적용합니다. 연간 세전 배당이 2천만원을 초과하거나 미수
        배당이 있으면 최종 금액은 표시하지 않습니다. {policy.reviewed} 확인 ·{' '}
        <a
          href="https://www.nts.go.kr/nts/na/ntt/selectNttInfo.do?mi=13452&nttSn=1350977"
          target="_blank"
          rel="noreferrer"
        >
          국세청 해외주식과 세금
        </a>
      </p>
      <h3>환율과 수익률</h3>
      <p>
        일별 환율을 선택하면 결측 시 직전 4일 안의 가장 최근 관측만 사용합니다.
        환율 효과는 시작 환율로 매번 환전하고 재투자한 경우와의 차이입니다. 달러
        손익은 달러 평가액에서 각 납입일에 환전한 달러 원금을 뺀 값입니다.
      </p>
      <p>
        투자자 수익률(XIRR)은 실제 납입일과 금액, 종료 평가액으로 구한 원화
        연환산 수익률입니다. 1년을 365일로 계산해 짧은 기간에는 값이 매우 커질
        수 있습니다. 시간가중 수익률(TWR)은 첫 매수 이후 매일 납입 직전 평가액을
        직전 잔고로 나눈 배수를 곱한 누적 성과입니다. 둘 다 순배당 재투자와
        환율을 반영합니다. 종목 비교의 가격 CAGR은 분할을 보정한 달러 종가만
        사용합니다.
      </p>
      {source.fed && (
        <p>
          환율 출처{' '}
          <a
            href="https://www.federalreserve.gov/releases/h10/hist/"
            rel="noreferrer"
            target="_blank"
          >
            미국 연방준비제도 이사회 H.10
          </a>{' '}
          · 뉴욕 정오 원/달러 · 마지막 관측 {source.fxLast}. 사후 공표되는
          비교용 환율이며 실제 환전·신고 환율과 다릅니다.
        </p>
      )}
      <p>
        자료 파일은 이 탭의 메모리에서 처리됩니다. 월별 시뮬레이터나 계좌 비교로
        이동하거나 다른 파일을 열면 현재 자료가 사라집니다. 사용할 권한이 있는
        자료만 선택하세요.
      </p>
      {source.example && (
        <button className="link" onClick={() => sampleFile(market)}>
          일별 JSON 예시 받기
        </button>
      )}
    </div>
  )
}
type Link = {
  plan: Strategy
  ids: string[]
  found: boolean
  short: boolean
  years: number
  capped: boolean
  future: boolean
}
/**
 * Reuse a monthly plan on daily data. Amounts and the exchange-rate choice
 * always fit. Tickers and the period are reused only when the data has them;
 * the returned facts let the notice say what changed.
 */
function adopt(next: Source, carry: Plan): Link {
  const { market, initialPlan } = next
  const ids = carry.holdings.map((h) => h.id)
  const found = ids.every((id) => market.instruments[id])
  const use = found ? ids : Object.keys(initialPlan.weights)
  const span = coverage(market, use)
  // Daily analysis uses observed prices only, up to 30 years.
  const years = Math.min(yearsOf(carry), 30)
  const months = years * 12
  const detail = detailOf(carry)
  return {
    plan: {
      ...initialPlan,
      weights: found
        ? Object.fromEntries(carry.holdings.map((h) => [h.id, h.weight]))
        : initialPlan.weights,
      initial: carry.initial * 10000,
      monthly: carry.monthly * 10000,
      fixed: detail
        ? detail.startFx === 1400 && detail.endFx === 1400
        : carry.fixed,
      ...range(market, use, months),
    },
    ids,
    found,
    short: monthNumber(span.end) - monthNumber(span.start) < months,
    years,
    capped: yearsOf(carry) > years,
    future: carry.future,
  }
}
export function Daily({
  cached,
  cache,
  pastEnabled,
  showRisk,
  overlay,
  open,
  focus = null,
  clearFocus = () => {},
  carry = null,
  clearCarry = () => {},
  choose = () => {},
}: {
  cached?: Source
  cache: (v?: Source) => void
  pastEnabled: boolean
  showRisk: boolean
  overlay: Overlay | null
  open: (v: Overlay | null) => void
  focus?: string | null
  clearFocus?: () => void
  carry?: Plan | null
  clearCarry?: () => void
  choose?: (m: Mode) => void
}) {
  const [source, setSource] = useState<Source>()
  const [plan, setPlan] = useState<Strategy>()
  const [result, setResult] = useState<Result>()
  const [error, fail] = useState('')
  const [usd, setUsd] = useState(false)
  const [revision, revise] = useState(0)
  const [span, setSpan] = useState(0)
  // The amounts run from the previous result to the new one, once.
  const before = useRef<Row | null>(null)
  useEffect(() => {
    if (result) before.current = null
  }, [result])
  const [link, setLink] = useState<Link | null>(null)
  const worker = useRef<Worker | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const generation = useRef(0)
  const missing =
    source &&
    (focus && !source.market.instruments[focus]
      ? focus
      : carry && link && !link.found && link.ids.some(findFund)
        ? link.ids.filter((id) => !source.market.instruments[id]).join('·')
        : null)
  const clearSelection = () => {
    clearFocus()
    clearCarry()
    setLink(null)
  }
  function run(next: Strategy, load?: Source['market']) {
    open(null)
    fail('')
    if (!load && (focus || carry)) clearSelection()
    setPlan(next)
    before.current = load ? null : (result?.rows.at(-1) ?? null)
    setSpan(0)
    setResult(undefined)
    window.scrollTo(0, 0)
    if (load) {
      worker.current?.terminate()
      const w = new Worker(new URL('./daily.worker.ts', import.meta.url), {
        type: 'module',
      })
      worker.current = w
      w.onmessage = ({ data }) => {
        if (w !== worker.current) return
        if (data.error) fail(data.error)
        else {
          setResult(data.result)
          revise((n) => n + 1)
        }
      }
      w.onerror = () =>
        fail('일별 계산을 시작할 수 없습니다. 다시 불러와 주세요.')
    }
    worker.current?.postMessage({
      market: load,
      example: source?.example,
      plan: next,
    })
  }
  async function load(f?: File, saved?: Source) {
    if (!saved) cache(undefined)
    const id = ++generation.current
    worker.current?.terminate()
    worker.current = null
    setSource(undefined)
    setPlan(undefined)
    setResult(undefined)
    fail('')
    open(null)
    try {
      const next = saved ?? (await loadMarket(f))
      if (id !== generation.current) return
      const linked = carry ? adopt(next, carry) : null
      if (f) cache(next)
      setSource(next)
      setLink(linked)
      setPlan(
        !linked && focus && next.market.instruments[focus]
          ? {
              ...next.initialPlan,
              weights: { [focus]: 100 },
              ...range(next.market, [focus]),
            }
          : (linked?.plan ?? next.initialPlan),
      )
    } catch (e) {
      if (id === generation.current)
        fail(
          e instanceof SyntaxError
            ? '올바른 JSON 파일이 필요합니다.'
            : e instanceof Error
              ? e.message
              : '파일을 확인해 주세요.',
        )
    }
  }
  useEffect(() => {
    void load(undefined, cached)
    return () => {
      generation.current++
      worker.current?.terminate()
    }
  }, [])
  // The drawdown view only needs the price series. Avoid copying the entire
  // market to a backtest worker until the account view is first opened.
  useEffect(() => {
    if (!missing && !showRisk && source && plan && !worker.current)
      run(plan, source.market)
  }, [missing, showRisk, source, plan])
  const edit = () => open('일별 투자 조건')
  const guide = () => open('자료와 계산 기준')
  const close = () => open(null)
  const input = (
    <>
      <input
        type="file"
        hidden
        ref={file}
        accept=".json,application/json"
        aria-label="일별 JSON 파일"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void load(f)
        }}
      />
      <button onClick={() => file.current?.click()}>
        <Upload size={16} />
        자료 열기
      </button>
    </>
  )

  const notice = source &&
    (missing || focus || Object.keys(source.excluded).length > 0) && (
      <aside
        className={focus || missing ? 'focusNotice' : 'historyNotice'}
        aria-live="polite"
      >
        <p>
          {missing ? (
            <>
              <b>{missing}</b> 자료가{' '}
              {source.example ? '가상 예시 자료' : '지금 열린 파일'}에 없습니다.
            </>
          ) : focus ? (
            <>
              <b>{focus}</b> 자료를 분석합니다.
            </>
          ) : null}
          {Object.entries(source.excluded).map(([ticker, first]) => (
            <span key={ticker}>
              {' '}
              {ticker} 자료 중 {first}부터 설정일({findFund(ticker)?.inception})
              전까지는 제외했습니다.
            </span>
          ))}
        </p>
        {(focus || missing) && (
          <button className="link" onClick={clearSelection}>
            선택 해제
          </button>
        )}
      </aside>
    )
  if (missing && source)
    return (
      <>
        {notice}
        <main id="main" className="daily">
          <section className="events surface">
            <h2>{showRisk ? '하락 분석' : '일별 투자 재현'}</h2>
            <p>
              선택한 종목의 일별 종가가 필요합니다. 사용할 권한이 있는
              Longviewbird 일별 JSON 파일을 열어 주세요. 파일은 이 탭에서만
              사용합니다.
            </p>
            <div className="reportActions">
              {input}
              {source.example ? (
                <button onClick={() => sampleFile(source.market)}>
                  예시 파일 받기
                </button>
              ) : (
                <button onClick={() => void load()}>파일 닫기</button>
              )}
            </div>
          </section>
          {overlay === '자료와 계산 기준' && (
            <Sheet title={overlay} dismiss={close}>
              <div className="notes">
                <h3>일별 자료 형식</h3>
                <p>
                  예시 파일의 instruments에 종목 코드를 키로 지정하고 일별 종가,
                  수정종가, 배당과 분할을 입력하세요. 환율을 생략하면 미국 연준
                  H.10 자료를 사용합니다. 가상 종목의 이름만 바꾸면 실제 이력을
                  재현할 수 없습니다.
                </p>
              </div>
            </Sheet>
          )}
        </main>
      </>
    )
  const shown = (w: Record<string, number>) =>
    Object.entries(w)
      .map(([k, v]) => k + ' ' + v + '%')
      .join(' · ')
  const linkNotice = carry &&
    link &&
    source &&
    plan &&
    JSON.stringify(plan) === JSON.stringify(link.plan) && (
      <aside className="focusNotice" aria-live="polite">
        <p>
          투자 시뮬레이터 조건을 가져왔습니다. 초기{' '}
          {fmt(link.plan.initial / 1e4)}
          만원 · 매월 {fmt(link.plan.monthly / 1e4)}만원 ·{' '}
          {link.plan.fixed ? '1,400원 고정 환율' : '자료 환율'}.{' '}
          {link.found ? (
            <>{shown(link.plan.weights)} 비중 그대로 계산합니다. </>
          ) : (
            <>
              {link.ids.map(label).join('·')} 자료가{' '}
              {source.example ? '가상 예시 자료' : '지금 열린 파일'}에 없어{' '}
              <b>{shown(link.plan.weights)}</b>로 계산합니다. 같은 종목이 든
              일별 JSON을 ‘자료 열기’로 선택하면 원래 비중으로 맞춥니다.{' '}
            </>
          )}
          {link.capped && '일별 분석은 최대 30년까지 계산합니다. '}
          {link.short
            ? `자료가 ${link.years}년보다 짧아 있는 기간 전체(${link.plan.start} – ${link.plan.end})를 씁니다. 일별 분석은 없는 기간을 생성하지 않습니다.`
            : `기간은 자료의 최근 ${link.years}년(${link.plan.start} – ${link.plan.end})입니다.`}
          {link.future &&
            (carry?.detail
              ? ' 미래의 가격·배당·환율 경로는 적용하지 않습니다. 환율은 위에 표시된 기준을 사용합니다.'
              : ' 일별 분석은 과거 자료만 계산하므로 미래 가정 수익률은 쓰지 않습니다.')}
        </p>
        <button className="link" onClick={clearCarry}>
          알림 닫기
        </button>
      </aside>
    )
  if (showRisk && source && plan)
    return (
      <>
        {notice}
        {linkNotice}
        <Drawdown
          onSelect={clearSelection}
          key={Object.keys(plan.weights).join(',')}
          source={source}
          initialId={Object.keys(plan.weights)[0]}
          input={input}
          guide={guide}
          notesOpen={overlay === '자료와 계산 기준'}
          dismiss={close}
          reset={() => void load()}
        />
      </>
    )
  if (!plan || !source || !result)
    return (
      <>
        {notice}
        {linkNotice}
        <main id="main" className="daily">
          <section className="events surface">
            <h2>{showRisk ? '하락 분석' : '일별 분석'}</h2>
            {error ? (
              <>
                <p role="alert">{error}</p>
                <div className="reportActions">
                  {input}
                  {source && plan && <button onClick={edit}>조건 수정</button>}
                  <button onClick={() => void load()}>기본 자료로 복귀</button>
                </div>
              </>
            ) : (
              <p role="status">
                {showRisk
                  ? '종가와 분할 이력을 확인하고 있습니다.'
                  : '거래일과 배당, 환율을 확인하고 있습니다.'}
              </p>
            )}
          </section>
          {source && plan && overlay === '일별 투자 조건' && (
            <Sheet title={overlay} dismiss={close}>
              <Conditions source={source} plan={plan} apply={(v) => run(v)} />
            </Sheet>
          )}
        </main>
      </>
    )
  const { rows, window: bounds, first, last, carried, investorAnnual } = result
  const end = rows.at(-1)!
  const cut = span ? rowAfter(rows, span, true) : null
  const seen = cut === null ? end : rows[cut]
  const reason =
    result.assessment.reason ||
    (seen.unpaid ? '이 시점에는 아직 받지 않은 배당이 있습니다.' : '')
  const market = source.market
  const fxDays = Object.keys(carried).length
  const ids = Object.keys(plan.weights)
  const missingDates = result.assumed > 0
  return (
    <>
      {notice}
      {linkNotice}
      <main id="main" className="daily">
        <section className="plan">
          <button className="edit bare" onClick={edit}>
            <span className="desc">
              <span className="names">
                {ids.map((id) => (
                  <span key={id}>
                    {id}
                    <small>{plan.weights[id]}%</small>
                  </span>
                ))}
              </span>
              <span className="terms">
                {plan.start} – {plan.end} <i /> 초기 {fmt(plan.initial / 10000)}
                만원 <i /> 매월 {fmt(plan.monthly / 10000)}만원
              </span>
            </span>
            <span className="sr">일별 투자 조건 변경</span>
          </button>
          <SetupButton edit={edit} />
          {input}
        </section>
        <ModeBar
          pastEnabled={pastEnabled}
          mode="daily"
          choose={choose}
          sources={[
            [
              '주가·배당',
              source.example
                ? '가상 예시 종목 · 실제 종목과 무관'
                : '내 파일 · ' + market.source,
            ],
            [
              '환율',
              plan.fixed
                ? '1달러당 1,400원 고정'
                : source.fed
                  ? '미국 연준 H.10 실제 환율 · ' + source.fxLast + '까지'
                  : '내 파일에 포함된 환율',
            ],
          ]}
        />
        <h1 className="sr">일별 장기투자 분석</h1>
        <article className="surface">
          <Chart
            key={revision}
            daily
            span={span}
            setSpan={setSpan}
            saleName="모두 팔면 받는 돈"
            before={before.current}
            rows={rows}
            guide={guide}
            usd={usd}
            setUsd={setUsd}
          />
          <Outcome
            stack={end.value >= 1e10}
            when={cut === null ? '' : periodName(span)}
            paid={usd ? '$' + fmt(seen.usdPaid) : won(seen.paid)}
            value={usd ? '$' + fmt(seen.usd) : won(seen.value)}
            valueNote={
              '재투자 순배당 ' +
              (usd ? '$' + fmt(seen.usdDiv) : won(seen.netDiv)) +
              ' 포함'
            }
            final={
              seen.takeHome !== null
                ? {
                    amount: won(seen.takeHome),
                    note:
                      (usd ? '원화 기준 · ' : '') +
                      '예상 양도세 ' +
                      won(seen.capitalTax!) +
                      ' 차감',
                  }
                : {
                    reason,
                    fix: source.example
                      ? '가상 일반계좌 기준입니다.'
                      : '매도 전까지의 분석을 제공합니다.',
                    action: source.example
                      ? ['조건 확인', edit]
                      : ['계산 기준 보기', guide],
                  }
            }
          >
            <div className="drop">
              <span>
                <ArrowDownRight />
                최대 낙폭 · 원화
              </span>
              <b className="negative">
                {pct(
                  Math.min(
                    ...rows
                      .slice(0, (cut ?? rows.length) + 1)
                      .map((r) => r.drop),
                  ),
                )}
              </b>
              <small>고점 대비 · 거래일 기준</small>
            </div>
          </Outcome>
        </article>
        <section className="events surface dataset">
          <h2>
            <CalendarDays size={18} /> {first} – {last}{' '}
            <small>{fmt(rows.length)}거래일</small>
          </h2>
          <p>
            {market.source} · {market.asOf} 기준 ·{' '}
            {plan.fixed
              ? '1달러당 1,400원 고정'
              : '환율 이월 ' + fxDays + '일 (최대 4일)'}
            {source.fed && !plan.fixed
              ? ' · 미국 연방준비제도 이사회 H.10'
              : ''}
          </p>
          <p>
            {missingDates
              ? '지급일 미상 ' +
                result.assumed +
                '건은 배당락일 재투자 가정입니다. '
              : '배당 지급일 기준으로 재투자합니다. '}
            {result.pending > 0 &&
              '종료 후 지급 예정 ' + result.pending + '건은 제외했습니다. '}
            일반 배당 원천세 15% 가정 ·{' '}
            {end.capitalTax === null
              ? '매도세 추정 제외'
              : '가상 전량 매도 추정'}
          </p>
          <div className="reportActions">
            <button onClick={() => open('일별 거래 원장')}>
              <ListOrdered size={16} />
              거래 원장
            </button>
            <button className="link" onClick={guide}>
              계산 기준과 출처
            </button>
          </div>
        </section>
        <section className="surface dailyTax report">
          <div className="taxHeading">
            <h2>일별 투자 정산</h2>
            {source.example && (
              <button
                className="link"
                onClick={() => {
                  const data = {
                    policy,
                    assessment: result.assessment,
                    plan,
                    first,
                    last,
                    end,
                    fxSource: plan.fixed ? '고정 1400원' : '미국 연준 H.10',
                    pending: result.pending,
                    assumed: result.assumed,
                    dataAsOf: market.asOf,
                    source: '가상 일별 예시',
                  }
                  download(
                    'longviewbird-daily-settlement.json',
                    new Blob([JSON.stringify(data, null, 2)], {
                      type: 'application/json',
                    }),
                  )
                }}
              >
                정산 JSON
              </button>
            )}
          </div>
          <Settlement
            last={end}
            reason={result.assessment.reason}
            unverified={!source.example}
          />
          {source.example && (
            <button className="link" onClick={edit}>
              세후 조건 확인
            </button>
          )}
        </section>
        <section className="events surface breakdown">
          <h2>
            투자 손익 <small>원화 · 매도 전</small>
          </h2>
          <div>
            투자자 연환산 수익률 · XIRR
            <b>
              {investorAnnual === null
                ? result.rateIssue === 'duration'
                  ? '— · 연환산할 보유 기간이 없습니다'
                  : '— · 수익률을 정확히 표시할 수 없습니다'
                : pct(investorAnnual)}
            </b>
          </div>
          <div>
            누적 시간가중 수익률 · TWR<b>{pct(end.unit - 1)}</b>
          </div>
          <div>
            환율 효과<b>{gain(end.fxEffect)}</b>
          </div>
        </section>
        <section className="events surface dataset">
          <h2>종목별 보유 내역</h2>
          <p>
            합산 결과는 선택한 공통 기간을 사용합니다. 종목별 전체 분석은 해당
            종목에 100% 투자한 경우를 최대 30년 동안 다시 계산합니다.
          </p>
          {bounds.periods.map(({ id, first, last }) => (
            <div key={id} className="assetPeriod">
              <span>
                <b>
                  {id} · {won(end.positions[id].value)}
                </b>
                <small>
                  보유 {end.positions[id].shares.toFixed(5)}주 · 자료 {first} –{' '}
                  {last}
                </small>
              </span>
              <button
                onClick={() =>
                  run({
                    ...plan,
                    weights: { [id]: 100 },
                    ...range(market, [id]),
                  })
                }
              >
                {id} 전체
              </button>
            </div>
          ))}
          <div className="reportActions">
            <button onClick={edit}>투자 조건 변경</button>
            <button className="link" onClick={() => run(source.initialPlan)}>
              처음 조건으로
            </button>
          </div>
        </section>
        <footer>
          <span>
            {source.example
              ? '가상 종목 · 실제 투자 성과와 무관합니다.'
              : '개인 자료 · 원자료의 정확성과 이용 권한을 확인하세요.'}
          </span>
          <button onClick={() => void load()}>기본 자료로 복귀</button>
        </footer>
      </main>
      {overlay && !isCommon(overlay) && (
        <Sheet title={overlay} dismiss={close}>
          {overlay === '일별 투자 조건' ? (
            <Conditions source={source} plan={plan} apply={(v) => run(v)} />
          ) : overlay === '일별 거래 원장' ? (
            <Journal result={result} />
          ) : (
            <Notes source={source} result={result} />
          )}
        </Sheet>
      )}
    </>
  )
}
