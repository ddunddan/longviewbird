import {
  useRef,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { ArrowDownRight, ArrowUpRight, Info, ScanLine } from 'lucide-react'
import { fmt, pct, signed, type Row } from './demo'
import type { Scenario } from './Scenarios'
import { periodName, periodsOf, rowAfter } from './period'
import { Rolling } from './Rolling'
import { strideOf, thin } from './thin'
export function Chart({
  rows,
  guide,
  risk = false,
  usd,
  setUsd,
  daily = false,
  filled = 0,
  scenarios = null,
  note,
  span,
  setSpan,
  saleName,
  before,
}: {
  /** Months from the start to look at; 0 is the whole plan. */
  span: number
  setSpan: (months: number) => void
  /** What the amount after tax is called. */
  saleName: string
  /** The end of the previous result, when this chart was just replaced. */
  before?: Row | null
  /** Low, entered and high growth, with the same months as `rows`. */
  scenarios?: Scenario[] | null
  /** What to know about the line, right below it. */
  note?: ReactNode
  /** Leading months generated from average growth, not recorded. */
  filled?: number
  daily?: boolean
  usd: boolean
  setUsd: (usd: boolean) => void
  rows: Row[]
  guide: () => void
  risk?: boolean
}) {
  const frame = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(880)
  const [principal, setPrincipal] = useState(true)
  const [compare, setCompare] = useState(true)
  const [at, setAt] = useState<number | null>(null)
  useLayoutEffect(() => {
    const el = frame.current!
    const observer = new ResizeObserver(() =>
      setWidth(Math.round(el.clientWidth)),
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const mobile = width < 560
  // Numbers run only when the result or the period behind them changes.
  const stamp = useMemo(() => ({}), [rows, span])
  const [seen, see] = useState(stamp)
  const [opened] = useState(stamp)
  if (seen !== stamp) {
    see(stamp)
    setAt(null)
  }
  const until = span ? rowAfter(rows, span, daily) : null
  const data = until === null ? rows : rows.slice(0, until + 1)
  const when = until === null ? '' : periodName(span) + ' '
  const last = data.length - 1
  // Index of the first recorded month.
  const seam = filled
  const current = data[at ?? last] ?? data[last]
  // The entered plan is the main line, so only the outer two are added.
  const others =
    compare && !risk && scenarios
      ? scenarios
          .filter((s) => s.id !== 'mid')
          .map((s) => ({ ...s, rows: s.rows.slice(0, data.length) }))
      : []
  const money = (v: number) => (usd ? '$' + fmt(v) : fmt(v) + '원')
  const value = (r: Row) => (risk ? r.drop : usd ? r.usd : r.value)
  const paid = (r: Row) => (usd ? r.usdPaid : r.paid)
  const delta = usd ? current.usdProfit : current.profit
  const amount = (r: Row) => (risk ? pct(r.drop) : money(value(r)))
  const height = mobile ? 218 : 292
  const right = width - (mobile ? 54 : 75),
    left = 7,
    top = 14,
    bottom = height - 27
  const raw = Math.max(
    ...data.map((r) =>
      risk ? -r.drop : Math.max(value(r), principal ? paid(r) : 0),
    ),
    ...others.flatMap((s) => s.rows.map(value)),
    risk ? 0.01 : 1,
  )
  const scale = 10 ** Math.floor(Math.log10(raw / 4))
  const tick =
    ([1, 1.25, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 9, 10].find(
      (v) => v * scale >= raw / 4,
    ) ?? 10) * scale
  const max = tick * 4
  const x = (i: number) => left + (i * (right - left)) / last
  const y = (v: number) =>
    bottom - (bottom - top) * (risk ? 1 + v / max : v / max)
  // The day being looked at stays on the line, so its dot never floats.
  const drawn = daily
    ? thin(data.map(value), right - left, at === null ? [] : [at])
    : data.map((_, i) => i)
  const stride = daily ? strideOf(data.length, right - left) : 1
  const points = (f: (r: Row) => number, from = data) =>
    drawn.map((i) => x(i).toFixed(2) + ',' + y(f(from[i])).toFixed(2)).join(' ')
  const axis = (n: number) =>
    risk
      ? (n ? '−' : '') + Number((n * 100).toFixed(2)) + '%'
      : n >= (usd ? 1e8 : 1e15)
        ? (usd ? '$' : '') +
          n.toLocaleString('ko-KR', {
            notation: 'compact',
            maximumSignificantDigits: 3,
          })
        : usd
          ? '$' + (n >= 1000 ? +(n / 1000).toFixed(2) + 'k' : fmt(n))
          : n >= 1e12
            ? +(n / 1e12).toFixed(2) + '조'
            : n >= 1e8
              ? +(n / 1e8).toFixed(3) + '억'
              : n >= 1e4
                ? +(n / 1e4).toFixed(2) + '만'
                : fmt(n)
  const cursor = at ?? last
  const move = (clientX: number) =>
    setAt(
      Math.max(
        0,
        Math.min(
          last,
          Math.round(
            ((clientX - frame.current!.getBoundingClientRect().left - left) /
              (right - left)) *
              last,
          ),
        ),
      ),
    )
  const cuts =
    width < 360
      ? 2
      : mobile
        ? 3
        : last === 120 || last === 60
          ? 5
          : last === 480 || last === 240
            ? 4
            : 6
  const statement =
    current.label +
    ' · ' +
    amount(current) +
    (risk ? '' : ' · 원금 ' + money(paid(current))) +
    others
      .map((s) => ' · ' + s.name + ' ' + money(value(s.rows[cursor])))
      .join('') +
    (cursor < seam ? ' · 자체 생성 구간' : '')
  const active = at !== null
  // Name line ends directly, but only where they sit well apart.
  const names = others.length
    ? [
        ...others.map((s) => ({ name: s.name, at: y(value(s.rows[last])) })),
        { name: '보통', at: y(value(data[last])) },
      ].sort((a, b) => a.at - b.at)
    : []
  const spaced = names.every((n, i) => !i || n.at - names[i - 1].at > 24)
  return (
    <section
      className="graph"
      aria-label={risk ? '월별 낙폭' : '투자 자산 추이'}
    >
      <div className="headline">
        <div className="titleline">
          {risk ? '고점 대비 하락률' : when + '계좌 평가액'}
          <button
            className="bare info"
            aria-label="계산 기준 보기"
            onClick={guide}
          >
            <Info size={16} />
          </button>
        </div>
        {!risk && (
          <div className="seg currencies" aria-label="표시 통화">
            {['원화', '달러'].map((l, i) => (
              <button
                key={l}
                aria-pressed={usd === !!i}
                onClick={() => setUsd(!!i)}
              >
                {l}
              </button>
            ))}
          </div>
        )}
        <div
          className={
            'figure ' +
            (risk ? 'negative' : amount(current).length > 15 ? 'longValue' : '')
          }
        >
          {risk ? (
            pct(current.drop)
          ) : (
            <>
              {usd ? '$' : ''}
              <Rolling
                key={String(usd)}
                value={value(current)}
                stamp={stamp}
                format={fmt}
                from={before ? value(before) : undefined}
              />
              {!usd && <small>원</small>}
            </>
          )}
        </div>
        {risk ? (
          <div className="riskLabel">
            {current.label} · 원화 기준, 납입금 변동 제외
          </div>
        ) : (
          <div
            className={
              'change ' +
              (Math.round(delta) > 0
                ? 'positive'
                : Math.round(delta) < 0
                  ? 'negative'
                  : '')
            }
          >
            {Math.round(delta) !== 0 &&
              (delta > 0 ? (
                <ArrowUpRight size={19} />
              ) : (
                <ArrowDownRight size={19} />
              ))}
            {signed(Math.round(delta))}
            {money(Math.abs(delta))}{' '}
            {paid(current) > 0 && (
              <strong>({pct(delta / paid(current))})</strong>
            )}
            <span>{active ? current.label : '원금 대비'}</span>
          </div>
        )}
        {!risk && current.takeHome !== null && (
          <div className="sold">
            {saleName}{' '}
            <b>
              <Rolling
                value={current.takeHome}
                stamp={stamp}
                format={fmt}
                from={before?.takeHome ?? undefined}
              />
              원
            </b>
          </div>
        )}
        <p className="sr" aria-live="polite">
          {stamp !== opened &&
            !risk &&
            `${when}계좌 평가액 ${money(value(data[last]))}`}
        </p>
      </div>
      <div className={'toolbar' + (filled || scenarios ? ' withFill' : '')}>
        <div className="keys">
          <span>
            <i />
            {risk ? '낙폭' : '평가액'}
          </span>
          {!risk && (
            <button
              className="bare"
              aria-pressed={principal}
              onClick={() => setPrincipal(!principal)}
            >
              <i />
              납입 원금
            </button>
          )}
          {!risk && scenarios && (
            <button
              className="bare scenarioKey"
              aria-pressed={compare}
              onClick={() => setCompare(!compare)}
            >
              {scenarios
                .filter((s) => s.id !== 'mid')
                .map((s) => (
                  <i key={s.id} style={{ borderColor: s.color }} />
                ))}
              비관·낙관
            </button>
          )}
          {seam > 0 && (
            <span className="filledKey">
              <i />
              자체 생성 · 하락장 없음
            </span>
          )}
        </div>
        <div className="period" role="group" aria-label="보는 시점">
          {periodsOf(rows, daily).map((n) => (
            <button
              key={n}
              aria-pressed={n ? until !== null && span === n : until === null}
              onClick={() => {
                setSpan(n)
                setAt(null)
              }}
            >
              {n ? periodName(n) : '전체'}
            </button>
          ))}
        </div>
      </div>
      <div
        className="plot"
        ref={frame}
        style={{ height }}
        role="slider"
        tabIndex={0}
        aria-label={daily ? '일별 그래프 탐색' : '월별 그래프 탐색'}
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={cursor}
        aria-valuetext={statement}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          move(e.clientX)
        }}
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse' || e.buttons) move(e.clientX)
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') setAt(null)
        }}
        onPointerCancel={() => setAt(null)}
        onBlur={() => setAt(null)}
        onKeyDown={(e) => {
          const keys: Record<string, number | null> = {
            ArrowLeft: cursor - 1,
            ArrowDown: cursor - 1,
            ArrowRight: cursor + 1,
            ArrowUp: cursor + 1,
            Home: 0,
            End: last,
            Escape: null,
          }
          if (Object.hasOwn(keys, e.key)) {
            e.preventDefault()
            const k = keys[e.key]
            setAt(k === null ? null : Math.min(last, Math.max(k, 0)))
          }
        }}
      >
        <svg width="100%" height={height} aria-hidden="true">
          <defs>
            <linearGradient
              id="wash"
              x1="0"
              y1={risk ? '100%' : '0'}
              x2="0"
              y2={risk ? '0' : '100%'}
            >
              <stop stopColor="#336dff" stopOpacity=".17" />
              <stop offset="1" stopColor="#336dff" stopOpacity=".012" />
            </linearGradient>
          </defs>
          {seam > 0 && (
            <g className="filledRange">
              <rect
                x={left}
                y={top}
                width={x(Math.min(seam, last)) - left}
                height={bottom - top}
                fill="#eef1f6"
              />
              <line
                x1={x(Math.min(seam, last))}
                x2={x(Math.min(seam, last))}
                y1={top}
                y2={bottom}
                stroke="#a9b5c9"
              />
            </g>
          )}
          {[0, 1, 2, 3, 4].map((i) => {
            const pos = y((risk ? -1 : 1) * i * tick)
            return (
              <g key={i}>
                <line
                  x1={left}
                  x2={right}
                  y1={pos}
                  y2={pos}
                  stroke="#e1e7f1"
                  strokeDasharray="4 4"
                />
                <text textAnchor="end" x={width - 1} y={pos + 4}>
                  {axis(i * tick)}
                </text>
              </g>
            )
          })}
          {Array.from({ length: cuts + 1 }, (_, i) => {
            const step = Math.round((last * i) / cuts)
            return (
              <text
                key={i}
                x={x(step)}
                y={height - 3}
                textAnchor={i === 0 ? 'start' : i === cuts ? 'end' : 'middle'}
              >
                {daily
                  ? last < 50
                    ? data[step].label.slice(5)
                    : data[step].label.slice(0, 7)
                  : last > 120 &&
                      data[step].month &&
                      data[step].month % 12 === 0 &&
                      data[step].label.endsWith('차')
                    ? data[step].month / 12 + '년'
                    : data[step].label.replace('개월 차', '개월')}
              </text>
            )
          })}
          <polygon
            fill="url(#wash)"
            points={
              left + ',' + y(0) + ' ' + points(value) + ' ' + right + ',' + y(0)
            }
          />
          {!risk && principal && (
            <polyline
              fill="none"
              stroke="#899ab6"
              strokeWidth="1.8"
              strokeDasharray="6 5"
              points={points(paid)}
            />
          )}
          {others.map((s) => (
            <polyline
              key={s.id}
              className="scenarioLine"
              points={points(value, s.rows)}
              fill="none"
              stroke={s.color}
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}
          <polyline
            points={points(value)}
            fill="none"
            stroke="#2864f6"
            strokeWidth={daily ? 1.6 : 2.6}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {active && (
            <line
              x1={x(cursor)}
              x2={x(cursor)}
              y1={top}
              y2={bottom}
              stroke="#738bac"
              strokeDasharray="4 4"
            />
          )}
          <circle
            cx={x(cursor)}
            cy={y(value(current))}
            r="10"
            fill="#2864f622"
          />
          <circle
            cx={x(cursor)}
            cy={y(value(current))}
            r="5.5"
            fill="#2864f6"
            stroke="white"
            strokeWidth="2"
          />
          {others.map((s) => (
            <circle
              key={s.id}
              cx={x(cursor)}
              cy={y(value(s.rows[cursor]))}
              r="4"
              fill={s.color}
              stroke="white"
              strokeWidth="2"
            />
          ))}
          {!active &&
            spaced &&
            names.map((n) => (
              <text
                key={n.name}
                className="lineName"
                textAnchor="end"
                x={right - 12}
                y={Math.max(n.at - 7, top)}
              >
                {n.name}
              </text>
            ))}
        </svg>
        {active && !mobile && (
          <div
            className="tip"
            style={{ left: x(cursor) + (cursor > last * 0.55 ? -214 : 16) }}
          >
            {current.label}
            {cursor < seam && ' · 자체 생성'}
            <div>
              {risk ? '낙폭' : '평가액'} <b>{amount(current)}</b>
            </div>
            {others.map((s) => (
              <div key={s.id}>
                {s.name} <b>{money(value(s.rows[cursor]))}</b>
              </div>
            ))}
            {!risk && (
              <div>
                원금 <b>{money(paid(current))}</b>
              </div>
            )}
          </div>
        )}
      </div>
      <div className="bounds">
        <span>
          {data[0].label} – {data[last].label}
        </span>
        {active ? (
          <button
            className="bare"
            aria-label="마지막 시점으로 돌아가기"
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => setAt(null)}
          >
            {current.label}{' '}
            {!mobile || risk
              ? ''
              : others.length
                ? others
                    .map((s) => `· ${s.name} ${axis(value(s.rows[cursor]))}`)
                    .join(' ')
                : '· 원금 ' + money(paid(current))}{' '}
            ×
          </button>
        ) : (
          <span>
            <ScanLine size={14} /> {mobile ? '터치' : '마우스'}로{' '}
            {daily ? '일별' : '월별'} 탐색
            {stride > 1 && ` · 선은 ${stride}거래일 간격`}
          </span>
        )}
      </div>
      {note}
    </section>
  )
}
