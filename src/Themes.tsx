import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDownRight,
  ArrowRight,
  ListChecks,
  SearchX,
  FileChartColumn,
} from 'lucide-react'
import { themes, type Theme, type Fund, type FundTicker } from './themeCatalog'
import { analyzeMarketDrawdown } from './drawdown'
import type { Market } from './market'
import { usdPrice } from './RiskPlot'
import { pct } from './demo'
import './themes.css'

type Actions = {
  market?: Market
  forecast: (id: FundTicker) => void
  analyze: (id: FundTicker, to: '#daily' | '#risk') => void
}
function FundCard({
  fund,
  market,
  forecast,
  analyze,
}: Actions & { fund: Fund }) {
  const { ticker } = fund
  const observation = useMemo(() => {
    if (!market) return null
    if (!market.instruments[ticker]) return '열린 파일에 이 종목이 없습니다.'
    try {
      const a = analyzeMarketDrawdown(market, ticker, market.asOf)
      return (
        <>
          내 파일 마지막 종가 · {a.last} <b>{usdPrice(a.close)}</b>
          <br />
          관측 고점 대비 {pct(a.drawdown)}
        </>
      )
    } catch (e) {
      return e instanceof Error ? e.message : '종가를 확인해 주세요.'
    }
  }, [market, ticker])
  return (
    <article className="fundCard surface" aria-labelledby={'fund-' + ticker}>
      <h3 id={'fund-' + ticker}>
        {ticker}
        {fund.conditional && <small>조건부 후보</small>}
      </h3>
      <p>{fund.exposure}</p>
      <p className="fundCaution">{fund.caution}</p>
      {observation && <p className="fileClose">{observation}</p>}
      <div className="fundActions">
        <button onClick={() => forecast(ticker)}>
          투자 시뮬레이션 <ArrowRight size={17} />
        </button>
        <button onClick={() => analyze(ticker, '#daily')}>
          <FileChartColumn size={15} />내 파일로 재현
        </button>
        <button onClick={() => analyze(ticker, '#risk')}>
          <ArrowDownRight size={16} />
          하락 분석에서 열기
        </button>
      </div>
    </article>
  )
}
function themeFromHash() {
  const id = location.hash.split('/')[1]
  return themes.find((t) => t.id === id) ?? themes[0]
}
export function Themes({
  criteria,
  forget,
  ...actions
}: Actions & { criteria: () => void; forget: () => void }) {
  const [theme, select] = useState(themeFromHash)
  const picker = useRef<HTMLDivElement>(null)
  // Keep the selected chip visible in the scrolling row on narrow screens.
  useEffect(() => {
    const row = picker.current
    const chip = row?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!row || !chip || row.scrollWidth <= row.clientWidth) return
    const left = chip.offsetLeft - row.offsetLeft
    if (
      left < row.scrollLeft ||
      left + chip.offsetWidth > row.scrollLeft + row.clientWidth
    )
      row.scrollLeft = left - 16
  }, [theme])
  useEffect(() => {
    const sync = () => select(themeFromHash())
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  function choose(t: Theme) {
    select(t)
    history.replaceState(null, '', '#themes/' + t.id)
  }
  return (
    <main id="main" className="themes">
      <div className="themesHead">
        <div>
          <h1>테마 탐색</h1>

          <p>
            미국 상장 ETF의 투자 대상을 비교하고 원하는 종목으로 계산해 보세요.
          </p>
        </div>
        <button onClick={criteria}>
          <ListChecks size={16} aria-hidden="true" />
          선정 기준과 한계
        </button>
      </div>
      <div
        className="themePicker"
        role="group"
        aria-label="테마 선택"
        ref={picker}
      >
        {themes.map((t) => (
          <button
            key={t.id}
            aria-pressed={t === theme}
            onClick={() => choose(t)}
          >
            {t.name}
            <small>{t.funds.length || '없음'}</small>
          </button>
        ))}
      </div>
      <section className="themeBody" aria-labelledby="theme-title">
        <div className="themeIntro">
          <h2 id="theme-title">{theme.name}</h2>
          <p>{theme.summary}</p>
        </div>
        {actions.market && (
          <div className="priceNotice">
            열린 파일 · {actions.market.source}{' '}
            <button className="link" onClick={forget}>
              파일 닫기
            </button>
          </div>
        )}
        {'none' in theme ? (
          <div className="noFund surface">
            <SearchX />
            <h3>검토 범위에서 적합한 미국 상장 ETF가 없습니다</h3>
            <p>{theme.none.reason}</p>
          </div>
        ) : (
          <>
            <p className="priceNotice">
              실시간 시세는 제공하지 않습니다. 미래 가정은 직접 입력하고, 과거
              투자와 하락 분석에는 내 파일의 일별 종가를 사용합니다.
            </p>
            <div className="fundGrid">
              {theme.funds.map((f) => (
                <FundCard key={f.ticker} fund={f} {...actions} />
              ))}
            </div>
          </>
        )}
      </section>
      <footer>
        현재 남은 종목 위주로 선정해 생존 편향이 있습니다. 표본이 적은 기간의
        결과에 유의하세요.
      </footer>
    </main>
  )
}
export function ThemeCriteria() {
  return (
    <div className="notes">
      <h3>무엇을 담았나요?</h3>
      <p>
        테마에 해당하는 사업과 편입 방식을 검토하고, 운용 이력과 거래 여건을
        고려해 테마마다 최대 세 개의 미국 상장 ETF를 골랐습니다. 유동성 확인이
        더 필요한 후보는 따로 표시합니다.
      </p>
      <h3>생존 편향과 전략 변경</h3>
      <p>
        청산된 테마 ETF가 빠져 과거 성과가 실제보다 좋아 보일 수 있습니다. 같은
        종목 코드라도 추종 지수나 편입 규칙이 달라질 수 있습니다. 관측 기간이
        짧으면 유사 하락 표본도 부족합니다.
      </p>
      <h3>내 자료로 분석하기</h3>
      <p>
        사용할 권한이 있는 일별 JSON을 열어 주세요. 설정일보다 이른 자료는
        제외합니다. 시세와 운용사 수치의 공개 재배포 권한은 확인되지 않았습니다.
        파일은 이 탭의 메모리에서만 사용하며 월별 화면이나 계좌 비교로
        이동하거나 새로고침하면 사라집니다.
      </p>
    </div>
  )
}
