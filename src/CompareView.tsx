import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { Market } from './market'
import {
  compareAssets,
  windows,
  type Comparison,
  type ComparisonMode,
} from './comparison'
import { pct, fmt } from './demo'
import { strideOf, thin } from './thin'
import './comparison.css'

const colors = ['#2359cf', '#b45509', '#00766c', '#8644b2', '#a52756']
const dots = ['●', '◆', '▲', '■', '✦']
const display = (value: number | undefined) =>
  value === undefined
    ? '—'
    : value.toLocaleString('ko-KR', {
        maximumFractionDigits: 2,
        minimumFractionDigits: 2,
      })
const tone = (v: number | null) =>
  v === null || v === 0 ? '' : v > 0 ? 'positive' : 'negative'

function PriceLines({ data }: { data: Comparison }) {
  const el = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(900)
  useLayoutEffect(() => {
    const target = el.current!
    const watcher = new ResizeObserver(() => setWidth(target.clientWidth))
    watcher.observe(target)
    return () => watcher.disconnect()
  }, [])
  const plot = useMemo(() => {
    const days = [
      ...new Set(
        Object.values(data.paths).flatMap((p) => p.map((v) => v.date)),
      ),
    ].sort()
    const origin = Date.parse(days[0]),
      duration = Date.parse(days.at(-1)!) - origin
    const x = (d: string) => (1000 * (Date.parse(d) - origin)) / duration
    const series = data.rows.map(
      (r) => new Map(data.paths[r.id].map((p) => [p.date, p.value])),
    )
    let min = 100,
      max = 100
    for (const line of series)
      for (const value of line.values()) {
        min = Math.min(min, value)
        max = Math.max(max, value)
      }
    const gap = Math.max(1, (max - min) / 4)
    const unit = 10 ** Math.floor(Math.log10(gap))
    const step = Math.ceil(gap / unit) * unit
    const bottom = Math.max(0, Math.floor(min / step) * step)
    const top = Math.max(bottom + step, Math.ceil(max / step) * step)
    const y = (value: number) => (240 * (top - value)) / (top - bottom)
    const labels = Array.from(
      { length: 1 + Math.round((top - bottom) / step) },
      (_, i) => bottom + i * step,
    )
    return { days, x, y, labels, series }
  }, [data])
  const { days, x, y, labels, series } = plot
  const end = days.length - 1
  const [index, move] = useState<number | null>(null)
  const at = index ?? end
  const date = days[at]
  const { lines, stride } = useMemo(() => {
    let stride = 1
    const lines = series.map((s) => {
      const line = [...s]
      // A shorter history takes only its own part of the width.
      const part = (width * (x(line.at(-1)![0]) - x(line[0][0]))) / 1000
      stride = Math.max(stride, strideOf(line.length, part))
      return thin(
        line.map(([, v]) => v),
        part,
        [line.findIndex(([d]) => d === date)],
      )
        .map((i) => x(line[i][0]).toFixed(2) + ',' + y(line[i][1]).toFixed(2))
        .join(' ')
    })
    return { lines, stride }
  }, [plot, width, date])
  const valueText =
    date +
    ' · ' +
    data.rows
      .map(({ id }, i) => id + ' ' + display(series[i].get(date)))
      .join(' · ')
  function point(client: number, el: HTMLDivElement) {
    const box = el.getBoundingClientRect()
    const target = ((client - box.left) * 1000) / box.width
    let i = 0,
      j = end
    while (i < j) {
      const m = Math.floor((i + j) / 2)
      if (x(days[m]) < target) i = m + 1
      else j = m
    }
    move(i > 0 && target - x(days[i - 1]) < x(days[i]) - target ? i - 1 : i)
  }
  return (
    <>
      <div className="cmpLegend">
        {data.rows.map(({ id }, i) => (
          <span key={id}>
            <b style={{ color: colors[i] }}>
              <span aria-hidden>{dots[i]}</span> {id}
            </b>{' '}
            {display(series[i].get(date))}
          </span>
        ))}
      </div>
      <div
        className="cmpPlot"
        ref={el}
        role="slider"
        aria-label="종목별 가격 지수 탐색"
        aria-valuemin={0}
        aria-valuemax={end}
        aria-valuenow={at}
        aria-valuetext={valueText}
        tabIndex={0}
        onBlur={() => move(null)}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          point(e.clientX, e.currentTarget)
        }}
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse' || e.buttons)
            point(e.clientX, e.currentTarget)
        }}
        onPointerCancel={() => move(null)}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') move(null)
        }}
        onKeyDown={(e) => {
          const key: Record<string, number> = {
            Home: 0,
            End: end,
            ArrowRight: at + 1,
            ArrowUp: at + 1,
            ArrowDown: at - 1,
            ArrowLeft: at - 1,
            PageDown: at - 21,
            PageUp: at + 21,
          }
          if (Object.hasOwn(key, e.key)) {
            e.preventDefault()
            move(Math.max(0, Math.min(key[e.key], end)))
          } else if (e.key === 'Escape') move(null)
        }}
      >
        {labels.map((v) => (
          <span key={v} style={{ top: y(v) / 2.4 + '%' }}>
            {fmt(v)}
          </span>
        ))}
        <svg
          viewBox="0 0 1000 240"
          preserveAspectRatio="none"
          width="100%"
          height="100%"
          aria-hidden
        >
          {labels.map((v) => (
            <line
              key={v}
              x2={1000}
              y1={y(v)}
              y2={y(v)}
              stroke="#d8e0ed"
              strokeDasharray="5 5"
            />
          ))}
          <line
            x2={1000}
            y1={y(100)}
            y2={y(100)}
            stroke="#8394ae"
            strokeDasharray="8 5"
          />
          {lines.map((line, i) => (
            <polyline
              key={i}
              points={line}
              fill="none"
              stroke={colors[i]}
              strokeWidth="1.5"
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
            />
          ))}
          <line
            x1={x(date)}
            x2={x(date)}
            y2={240}
            stroke="#617493"
            strokeDasharray="4 3"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {series.map(
          (s, i) =>
            s.has(date) && (
              <b
                aria-hidden
                key={i}
                style={{
                  top: y(s.get(date)!) / 2.4 + '%',
                  left: x(date) / 10 + '%',
                  color: colors[i],
                }}
              >
                {dots[i]}
              </b>
            ),
        )}
      </div>
      <div className="cmpDates">
        <span>{days[0]}</span>
        {index !== null ? (
          <b>{date}</b>
        ) : (
          stride > 1 && <span>선은 {stride}거래일 간격</span>
        )}
        <span>{days[end]}</span>
      </div>
    </>
  )
}

export function CompareView({
  market,
  initial,
  asOf,
  example,
  back,
}: {
  market: Market
  initial: string
  asOf: string
  example: boolean
  back: (id?: string, last?: string) => void
}) {
  const symbols = Object.keys(market.instruments)
  const [ids, setIds] = useState([
    initial,
    ...symbols.filter((k) => k !== initial).slice(0, example ? 2 : 1),
  ])
  const [mode, selectMode] = useState<ComparisonMode>('common')
  const [years, period] = useState(30)
  const analysis = useMemo(() => {
    try {
      return { data: compareAssets(market, ids, mode, asOf, years) }
    } catch (e) {
      return {
        error: e instanceof Error ? e.message : '비교 자료를 확인해 주세요.',
      }
    }
  }, [market, ids, mode, asOf, years])
  const { data } = analysis
  return (
    <div className="comparison">
      <div className="cmpBar">
        <button className="bare" onClick={() => back()}>
          <ChevronLeft size={16} />
          하락 분석으로
        </button>
        <span>
          {example ? '가상 주가' : '개인 자료'} · {asOf}까지
        </span>
      </div>
      <article className="surface cmpPanel">
        <div className="cmpTitle">
          <h2>
            종목 비교 <small>{ids.length}/5</small>
          </h2>
          <div className="seg">
            {(['common', 'individual'] as const).map((m) => (
              <button
                key={m}
                aria-pressed={mode === m}
                onClick={() => selectMode(m)}
              >
                {m === 'common' ? '공통 기간' : '종목별 기간'}
              </button>
            ))}
          </div>
        </div>
        <div className="cmpSelect" role="group" aria-label="비교 종목 선택">
          {symbols.map((k) => (
            <button
              key={k}
              aria-pressed={ids.includes(k)}
              disabled={!ids.includes(k) && ids.length >= 5}
              onClick={() =>
                setIds(
                  ids.includes(k) ? ids.filter((v) => v !== k) : [...ids, k],
                )
              }
            >
              {k}
            </button>
          ))}
        </div>
        <div className="cmpPeriod">
          <strong>시작가 = 100</strong>
          <div className="period">
            {windows.map((n) => (
              <button
                key={n}
                aria-pressed={years === n}
                onClick={() => period(n)}
              >
                {n === 30 ? '최대 30년' : n + '년'}
              </button>
            ))}
          </div>
        </div>
        {data ? (
          <PriceLines key={[mode, years, ...ids].join(':')} data={data} />
        ) : (
          <p className="riskEmpty" role="alert">
            {analysis.error}
          </p>
        )}
        {data?.rows.some((r) => r.last < asOf) && (
          <p role="status" className="cmpNote">
            선택한 기준일보다 이전에 끝나는 자료가 있습니다. 아래 종목별 마지막
            관측일을 확인하세요.
          </p>
        )}
        <p className="cmpNote">
          {mode === 'common'
            ? '공통 거래일의 첫 종가를 100으로 맞췄습니다.'
            : '각 종목의 첫 종가가 100입니다. 기간이 다르면 누적 수익률을 직접 비교하기 어렵습니다.'}{' '}
          관측값이 없는 날은 ‘—’로 표시합니다.
        </p>
      </article>
      {data && (
        <section className="surface cmpPanel">
          <h2>기간별 수익과 낙폭</h2>
          <p className="cmpNote">
            분할을 보정한 달러 종가 기준 · 배당, 환율, 세금 제외
          </p>
          <div className="cmpGrid">
            {data.rows.map((row, i) => (
              <article key={row.id} className="cmpRow">
                <div className="cmpKey">
                  <button
                    className="bare"
                    aria-label={row.id + ' 하락 분석 열기'}
                    onClick={() => back(row.id, row.last)}
                  >
                    <span aria-hidden style={{ color: colors[i] }}>
                      {dots[i]}
                    </span>
                    {row.id} <ChevronRight size={15} />
                  </button>
                  <small>
                    {row.first} – {row.last} · {fmt(row.count)}일
                  </small>
                </div>
                {(
                  [
                    ['가격 수익률', row.priceReturn],
                    ['가격 CAGR', row.cagr],
                    ['최대 낙폭', row.maxDrawdown],
                    ['종료일 낙폭', row.drawdown],
                  ] as const
                ).map(([label, v]) => (
                  <div key={label}>
                    <span>{label}</span>
                    <strong className={tone(v)}>
                      {v === null ? '—' : pct(v)}
                    </strong>
                  </div>
                ))}
              </article>
            ))}
          </div>
          <p className="cmpNote">
            가격 CAGR은 종목의 연복리 가격 수익률입니다. 분할 보정 후 종료가를
            시작가로 나눈 배수를 365일 기준으로 연환산합니다. 365일 미만은
            표시하지 않습니다. 최대 낙폭과 종료일 낙폭은 표시된 각 기간의 고점
            기준입니다. 종목명을 누르면 해당 종료일까지 최대 30년의 하락 분석을
            엽니다.
          </p>
        </section>
      )}
    </div>
  )
}
