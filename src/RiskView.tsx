import { useMemo, useState, type ReactNode } from 'react'
import { ChevronDown, Info, CalendarDays } from 'lucide-react'
import { analyzeMarketDrawdown, type Analysis, type Hit } from './drawdown.ts'
import { fmt, pct } from './demo'
import type { loadMarket } from './marketSource'
import { Sheet } from './Sheet'
import { RiskPlot, usdPrice } from './RiskPlot'
import './risk.css'
import { CompareView } from './CompareView'

type Source = Awaited<ReturnType<typeof loadMarket>>
const terms = ['6개월', '1년', '3년']
const elapsed = (v: number) => fmt(v) + '일'
function Rate({ v }: { v: number | null }) {
  return (
    <b className={v === null || v === 0 ? '' : v > 0 ? 'positive' : 'negative'}>
      {v === null ? '—' : pct(v)}
    </b>
  )
}
function Distribution({
  analysis: a,
  label,
}: {
  analysis: Analysis
  label: string
}) {
  const n = a.events.length
  const last = a.events.at(-1)
  return (
    <section className="events surface riskReport">
      <div className="riskReportHeading">
        <h2>처음 도달한 뒤 어떻게 됐을까?</h2>
        <span>
          {label} · {a.first} – {a.last}
        </span>
      </div>
      {a.threshold > 0 && (
        <p>
          전체 관측 기간 중 고점 대비 {pct(-a.threshold)} 이하로 처음 내려간
          날부터 계산합니다. 종전 고점을 회복하기 전까지 한 건으로 셉니다.
        </p>
      )}
      {!n ? (
        <p className="riskEmpty" role="status">
          {a.threshold
            ? '이 기준까지 하락한 사례가 없습니다. 다른 기준을 선택해 보세요.'
            : '최근 종가가 관측 고점입니다. 비교할 하락 기준을 선택해 보세요.'}
        </p>
      ) : (
        <>
          <div className="riskMeasures">
            <div>
              도달 사건<b>{n}건</b>
            </div>
            <div>
              가장 큰 추가 하락
              <Rate
                v={
                  a.events.some((e) => e.observedDays > 0)
                    ? a.additional.min
                    : null
                }
              />
            </div>
            <div>
              회복기간 중앙값
              <b>
                {a.recoveryMedian === null
                  ? '산출 불가'
                  : elapsed(a.recoveryMedian)}
              </b>
            </div>
            <div>
              미회복<b>{a.incomplete}건</b>
            </div>
          </div>
          {a.incomplete > 0 && last && (
            <p className="ongoing">
              진행 중 · {last.hitDate} 첫 도달
              {last.observedDays === 0
                ? ' · 도달일 이후 종가가 없습니다.'
                : ' 후 ' +
                  elapsed(last.observedDays) +
                  ' 경과. 기준일까지의 최대 추가 하락은 ' +
                  pct(last.additional) +
                  '입니다.'}
            </p>
          )}
        </>
      )}
      <h3>도달일 종가 대비 수익률</h3>
      <table
        className="outcomes"
        aria-label="기간별 유효 표본 및 달러 가격 수익률"
      >
        <thead>
          <tr>
            <th>기간</th>
            <th>표본</th>
            <th>최소</th>
            <th>중앙값</th>
            <th>최대</th>
            <th>상승</th>
          </tr>
        </thead>
        <tbody>
          {a.stats.map((s, i) => (
            <tr key={i}>
              <td>{terms[i]}</td>
              <td>{s.n}건</td>
              <td>
                <Rate v={s.min} />
              </td>
              <td>
                <Rate v={s.median} />
              </td>
              <td>
                <Rate v={s.max} />
              </td>
              <td>
                {s.n ? (
                  <>
                    {((100 * s.positive) / s.n).toFixed(1)}%
                    <small>
                      {s.positive}/{s.n}건
                    </small>
                  </>
                ) : (
                  '—'
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        각 기간까지 관측된 사건만 집계합니다. 상승은 수익률이 0%보다 큰 사례의
        비율입니다.
      </p>
      {n > 0 && (
        <p className="sampleNote">
          {a.stats.some((s) => s.n < 5) &&
            '유효 표본이 5건 미만인 기간이 있습니다. '}
          수익률의 관측 구간이 겹칠 수 있습니다. 과거 빈도를 미래 확률로
          해석하지 마세요.
        </p>
      )}
    </section>
  )
}
function EventRow({ hit: e }: { hit: Hit }) {
  return (
    <details className="incident">
      <summary>
        <span>
          {e.hitDate}
          {e.recoveryDate === null && <small>진행 중</small>}
        </span>
        <Rate v={e.hitDrop} />
        <Rate v={e.observedDays > 0 ? e.additional : null} />
        <span>
          {e.recoveryDays === null ? '미회복' : elapsed(e.recoveryDays)}
        </span>
        <ChevronDown size={16} />
      </summary>
      <div className="incidentData">
        <div>
          <span>종전 고점</span>
          <b>{usdPrice(e.peakPrice)}</b>
          <small>{e.peakDate}</small>
        </div>
        <div>
          <span>최초 도달</span>
          <b>{usdPrice(e.hitPrice)}</b>
          <small>{e.hitDate}</small>
        </div>
        <div>
          <span>관측 최저</span>
          <b>{usdPrice(e.lowPrice)}</b>
          <small>{e.lowDate}</small>
        </div>
        <div>
          <span>종전 고점 회복</span>
          <b>{e.recoveryDate ?? '미회복'}</b>
          <small>도달 후 {elapsed(e.observedDays)} 관측</small>
        </div>
        {terms.map((name, i) => (
          <div key={name}>
            <span>{name} 후</span>
            <Rate v={e.returns[i]} />
            <small>{e.returnDates[i] ?? '관측 부족'}</small>
          </div>
        ))}
      </div>
    </details>
  )
}
function Incidents({ events }: { events: Hit[] }) {
  const [count, show] = useState(10)
  return (
    <section className="events surface incidents">
      <h2>
        사건별 기록 <small>{events.length}건</small>
      </h2>
      <p>행을 열어 고점과 도달일, 기간별 수익률의 실제 관측일을 확인하세요.</p>
      <div className="incidentHeader">
        <span>최초 도달일</span>
        <span>당시 낙폭</span>
        <span>추가 하락</span>
        <span>회복까지</span>
      </div>
      {events
        .slice(-count)
        .reverse()
        .map((e) => (
          <EventRow key={e.hitDate} hit={e} />
        ))}
      {events.length > count && (
        <button className="moreHits" onClick={() => show(count + 10)}>
          이전 사건 더 보기 <ChevronDown size={16} />
        </button>
      )}
    </section>
  )
}
function Method({ source }: { source: Source }) {
  return (
    <div className="notes">
      <h3>종목의 달러 가격을 비교합니다</h3>
      <p>
        {source.market.source} · 자료 기준 {source.market.asOf}.{' '}
        {source.example
          ? '연준 환율 관측 날짜에 만든 가상 주가입니다. 실제 미국 증시 거래일과 다릅니다.'
          : '일별 파일의 종가입니다. 장외·실시간 가격과 개별 체결 시각은 제공하지 않습니다.'}
      </p>
      <p>
        기준일까지 관측한 마지막 종가에서 최대 30년을 거슬러 올라갑니다.
        분할·병합만 보정하고, 배당·세금·원달러 환율은 제외합니다. 일별 분석에서
        보는 원화 계좌 낙폭과 다를 수 있습니다. 거래일 목록이나 다른 종목에 있는
        날짜의 종가가 빠졌거나 7일 넘게 관측이 없으면 분석을 중단합니다. 모든
        종목에서 같은 날이 빠졌고 거래일 목록도 없으면 휴장과 누락을 구분하기
        어렵습니다.
      </p>
      <h3>고점과 하락 사건</h3>
      <p>
        관측 고점은 그날까지 가장 높은 종가입니다. 동률이면 가장 최근 날짜를
        택합니다. 52주 고점은 마지막 관측일 포함 364일간의 별도 비교값입니다.
        관측 시작 전의 고점이나 장중 가격은 알 수 없습니다.
      </p>
      <p>
        관측 고점 대비 낙폭이 기준에 처음 닿거나 넘어선 날을 한 번만 기록합니다.
        종전 고점 이상으로 마감해야 다음 사건을 셉니다. ‘같은 낙폭’은 선택한
        시점의 반올림 전 비율로 과거를 다시 분류한 결과이며 당시의 매매 신호가
        아닙니다.
      </p>
      <h3>추가 하락과 회복</h3>
      <p>
        도달일 종가에서 회복 전까지 관측한 최저 종가의 변화율을 표시합니다.
        미회복은 분석 종료일까지 추적하므로 더 하락할 수 있습니다. 도달일 이후
        종가가 없으면 추가 하락을 ‘—’로 표시합니다.
      </p>
      <p>
        회복기간은 최초 도달일부터 종전 고점을 회복하기까지의 달력 일수입니다.
        미회복은 마지막 관측일까지 포함해 Kaplan–Meier 방식으로 계산합니다. 추정
        미회복 비율이 처음 50% 이하가 된 날을 중앙값으로 두고, 해당 시점이
        없으면 산출하지 않습니다. 검열과 회복 시점이 독립적이라는 가정이 맞지
        않을 수 있습니다. 남은 회복기간 예측에는 쓸 수 없습니다.
      </p>
      <h3>공통 기간과 종목별 기간</h3>
      <p>
        ‘종목 비교’에서는 기준일까지의 일별 가격을 최대 30년간 봅니다. 공통
        기간은 가장 늦은 시작일과 가장 이른 종료일 사이입니다. 종목별 기간은
        각자 마지막 관측일에서 거슬러 올라갑니다. 선택한 기간 안에서 고점을 다시
        계산하므로 단일 종목 하락 분석과 낙폭이 다를 수 있습니다.
      </p>
      <p>
        가격 지수는 분할 보정 종가를 시작가로 나누고 100을 곱합니다. 연복리
        수익률은 (종료가 ÷ 시작가)의 (365 ÷ 경과일) 제곱에서 1을 뺍니다. 보유
        기간이 365일 미만이면 표시하지 않습니다.
      </p>
      <h3>표본과 한계</h3>
      <p>
        6·12·36개월 뒤 같은 날짜가 없으면 해당 월 말일을 택하고, 그날 또는 이후
        처음 관측된 종가를 도달일 종가와 비교합니다. 회복 여부와 무관하게 해당
        기간 자료가 있는 경우만 집계합니다. 서로 다른 사건도 수익률 관측 구간이
        겹칩니다.
      </p>
      <p>
        현재 남아 있는 종목 중심의 선택 편향, 짧은 이력, 전략·추종지수 변경에
        유의하세요. 5건 미만 표시는 표본이 적다는 안내용 기준입니다. 추가 하락의
        끝이나 매수 시점을 판정하지 않습니다.
      </p>
      <p className="sources">
        <a
          href="https://www.itl.nist.gov/div898/handbook/apr/section2/apr215.htm"
          target="_blank"
          rel="noreferrer"
        >
          NIST의 Kaplan–Meier 추정법
        </a>
      </p>
    </div>
  )
}

function Results({
  result: a,
  label,
  guide,
  threshold,
  choose,
}: {
  result: Analysis
  label: string
  guide: () => void
  threshold?: number
  choose: (n?: number) => void
}) {
  const short = Date.parse(a.last) - Date.parse(a.first) < 363 * 86400000
  return (
    <>
      <article className="surface">
        <div className="graph">
          <div className="peakHead">
            <div>
              <div className="titleline">
                관측 고점 대비
                <button
                  className="bare info"
                  aria-label="하락 계산 기준"
                  onClick={guide}
                >
                  <Info size={16} />
                </button>
              </div>
              <div className={'figure ' + (a.drawdown ? 'negative' : '')}>
                {pct(a.drawdown)}
              </div>
              <div className="quoteDay">
                분석 종가 · {a.last} <strong>{usdPrice(a.close)}</strong>
              </div>
            </div>
            <div className="peakFacts">
              <div>
                <span>관측 고점</span>
                <b>{usdPrice(a.peakPrice)}</b>
                <small>
                  {a.peakDate} · {elapsed(a.peakDays)} 전
                </small>
              </div>
              <div>
                <span>{short ? '확보 기간' : '52주'} 고점 대비</span>
                <Rate v={a.weekDrawdown} />
                <small>
                  {usdPrice(a.weekPeakPrice)} · {a.weekPeakDate} ·{' '}
                  {elapsed(a.weekDays)} 전
                </small>
              </div>
            </div>
          </div>
          <RiskPlot key={a.first + a.last} analysis={a} />
        </div>
        <div className="thresholdPanel">
          <span>하락 기준</span>
          <div className="choices" aria-label="하락 사건 선택 기준">
            {[undefined, 0.05, 0.1, 0.2, 0.3].map((t) => (
              <button
                key={t ?? 0}
                aria-pressed={threshold === t}
                onClick={() => choose(t)}
              >
                {t === undefined ? '같은 낙폭' : '−' + t * 100 + '%'}
              </button>
            ))}
          </div>
        </div>
      </article>
      <Distribution analysis={a} label={label} />
      {!!a.events.length && (
        <Incidents key={a.first + a.last + a.threshold} events={a.events} />
      )}
    </>
  )
}

export function Drawdown({
  onSelect,
  source,
  initialId,
  input,
  guide,
  notesOpen,
  dismiss,
  reset,
}: {
  source: Source
  onSelect: () => void
  initialId: string
  input: ReactNode
  guide: () => void
  notesOpen: boolean
  dismiss: () => void
  reset: () => void
}) {
  const { market } = source
  const [id, ticker] = useState(initialId)
  const [comparing, compare] = useState(false)
  const [threshold, choose] = useState<number>()
  const [date, setDate] = useState('')
  const dates = useMemo(
    () => Object.keys(market.instruments[id].prices).sort(),
    [market, id],
  )
  const asOf = date || dates.at(-1)!
  const computed = useMemo(() => {
    try {
      return { result: analyzeMarketDrawdown(market, id, asOf, threshold) }
    } catch (e) {
      return {
        error:
          e instanceof Error ? e.message : '하락 통계를 계산할 수 없습니다.',
      }
    }
  }, [market, id, asOf, threshold])
  const a = computed.result
  return (
    <main id="main" className="riskView">
      <h1 className="sr">종목별 하락 분석</h1>
      {comparing ? (
        <CompareView
          market={market}
          initial={id}
          example={source.example}
          asOf={asOf}
          back={(selected, last) => {
            if (selected && last) {
              if (selected !== id) onSelect()
              ticker(selected)
              setDate(last)
              choose(undefined)
            }
            compare(false)
            window.scrollTo(0, 0)
          }}
        />
      ) : (
        <>
          <div className="riskTools">
            <label>
              <span className="sr">분석 종목</span>
              <select
                value={id}
                onChange={(e) => {
                  onSelect()
                  ticker(e.target.value)
                  setDate('')
                }}
              >
                {Object.keys(market.instruments).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <span className="sourceLabel">
              {source.example ? '가상 주가' : '개인 자료'} · 달러 종가 · 실시간
              미지원
            </span>
            <label className="asOf">
              <CalendarDays size={16} />
              기준일
              <input
                type="date"
                min={dates[0]}
                max={market.asOf}
                value={asOf}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            {date && date !== dates.at(-1) && (
              <button className="link" onClick={() => setDate('')}>
                최근
              </button>
            )}
            {Object.keys(market.instruments).length > 1 && (
              <button className="compareOpen" onClick={() => compare(true)}>
                종목 비교
              </button>
            )}
            {input}
          </div>
          {a ? (
            <>
              {a.last !== asOf ? (
                <p className="riskDateNote" role="status">
                  선택한 날짜에 관측값이 없어 {a.last} 종가까지 사용했습니다.
                </p>
              ) : a.last === dates.at(-1) && a.last < market.asOf ? (
                <p className="riskDateNote" role="status">
                  자료 기준일은 {market.asOf}이며 {id}의 마지막 종가는 {a.last}
                  입니다.
                </p>
              ) : null}
              <Results
                key={id}
                result={a}
                label={
                  id + ' · ' + (source.example ? '가상 주가' : '개인 자료')
                }
                guide={guide}
                threshold={threshold}
                choose={choose}
              />
              <section className="riskMeta">
                <p>
                  {market.source} · {a.first} – {a.last} ·{' '}
                  {fmt(a.points.length)}개 종가 ·{' '}
                  {source.example ? '가상 예시' : '보관 자료'} · 실시간 시세
                  미지원
                </p>
                <p>
                  분할 보정 · 배당과 환율 제외 · 생존 편향과 상품 전략 변경에
                  유의하세요.
                </p>
              </section>
            </>
          ) : (
            <section className="events surface">
              <p role="alert">{computed.error}</p>
            </section>
          )}
        </>
      )}
      <footer>
        <button onClick={guide}>계산 기준과 한계</button>
        <button onClick={reset}>기본 자료로 복귀</button>
      </footer>
      {notesOpen && (
        <Sheet title="자료와 계산 기준" dismiss={dismiss}>
          <Method source={source} />
        </Sheet>
      )}
    </main>
  )
}
