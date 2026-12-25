import { useMemo, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, Pencil } from 'lucide-react'
import { portfolioRate } from './links'
import {
  itemIssue,
  nameOf,
  names,
  runPortfolio,
  studioIssue,
  type Outcome,
  type Portfolio,
  type Studio,
} from './portfolio'
import { PortfolioEditor } from './PortfolioEditor'
import { PortfolioChart } from './PortfolioChart'
import { shortWon } from './AgeChart'
import { fmt } from './demo'
import './accounts.css'
import './pension.css'
import './portfolio.css'

const money = (n: number) => fmt(n) + '원'
// Table cells: whole won when small, two decimals of 억 when large.
const cell = (n: number) =>
  n < 0.5
    ? '0'
    : n < 1e6
      ? fmt(n)
      : n < 1e8
        ? fmt(n / 1e4) + '만'
        : n < 1e12
          ? (n / 1e8).toFixed(2) + '억'
          : shortWon(n)
const percent = (n: number) =>
  (100 * n).toLocaleString('ko-KR', { maximumFractionDigits: 1 }) + '%'
const colors = ['#2359cf', '#b45509', '#00766c']
const dots = ['●', '◆', '▲']
const describe = (p: Portfolio) =>
  p.holdings
    .map(
      (h) => `${nameOf(h.id)}\u00a0${Number.isFinite(h.weight) ? h.weight : 0}`,
    )
    .join(' · ') + (p.rebalance ? ' · 해마다 맞춤' : '')

type Result = {
  at: number
  name: string
  color: string
  dot: string
  p: Portfolio
  r: Outcome
}

function Title({ v }: { v: Pick<Result, 'name' | 'color' | 'dot' | 'p'> }) {
  return (
    <h3>
      <span style={{ color: v.color }}>
        <span aria-hidden="true">{v.dot}</span> {v.name}
      </span>{' '}
      <small>{describe(v.p)}</small>
    </h3>
  )
}

/** Sends a portfolio's rate to a retirement plan. */
type UseRate = (kind: 'fire' | 'life', rate: number, from: string) => void

export function PortfolioView({
  bar,
  s,
  set,
  reset,
  back,
  use,
}: {
  bar: ReactNode
  s: Studio
  set: (s: Studio) => void
  reset: () => void
  back: () => void
  use: UseRate
}) {
  const [selected, select] = useState(0)
  const at = Math.min(selected, s.items.length - 1)
  const [open, expand] = useState(
    () => window.matchMedia('(min-width: 901px)').matches,
  )
  const issue = studioIssue(s)
  const all = useMemo(
    () =>
      s.items.map((p, i) => ({
        at: i,
        name: names[i],
        color: colors[i],
        dot: dots[i],
        p,
        r: studioIssue(s) || itemIssue(p, s.rates) ? null : runPortfolio(s, p),
      })),
    [s],
  )
  const list = all.filter((v): v is Result => !!v.r)
  const broken = all.filter((v) => !v.r)
  const edit = (i: number) => {
    select(i)
    expand(true)
    document.querySelector('.accountInputs')?.scrollIntoView({ block: 'start' })
  }
  return (
    <main id="main" className="accountView pensionView">
      <button className="link folioBack" onClick={back}>
        <ChevronLeft size={16} />
        투자 시뮬레이터로
      </button>
      <div className="accountTitle">
        <h1>포트폴리오 비교</h1>
        <p>
          같은 돈을 다르게 나눠 담으면 얼마나 달라지는지 세금까지 계산합니다.
        </p>
        <span>2026년 세법 · 직접 정한 수익률</span>
      </div>
      {bar}
      <div className="accountLayout">
        <PortfolioEditor
          s={s}
          set={set}
          at={at}
          select={select}
          open={open}
          expand={expand}
          reset={() => {
            reset()
            select(0)
          }}
        />
        <div className="accountResults">
          {(issue || broken.length > 0) && (
            <section className="accountPanel surface">
              <h2>조건을 확인해 주세요</h2>
              {issue ? (
                <p role="alert">{issue}</p>
              ) : (
                broken.map((v) => (
                  <p key={v.name}>
                    포트폴리오 {v.name}: {itemIssue(v.p, s.rates)}
                  </p>
                ))
              )}
              {!open && (
                <button onClick={() => edit(broken[0]?.at ?? at)}>
                  구성과 가정 열기
                </button>
              )}
            </section>
          )}
          {list.length > 0 && (
            <Results s={s} list={list} edit={edit} use={use} />
          )}
          <Basis />
        </div>
      </div>
    </main>
  )
}

function Results({
  s,
  list,
  edit,
  use,
}: {
  s: Studio
  list: Result[]
  edit: (i: number) => void
  use: UseRate
}) {
  // Compare every portfolio on the same basis, before tax if any tax is open.
  const settled = list.every((v) => v.r.takeHome !== null)
  const final = (v: Result) => (settled ? v.r.takeHome! : v.r.value)
  const ranked = [...list].sort((a, b) => final(b) - final(a))
  const gap = Math.round(final(ranked[0])) - Math.round(final(ranked.at(-1)!))
  const peak = Math.max(...list.map(final), list[0].r.paid)
  const safe = [...list].sort((a, b) => a.r.lost - b.r.lost)
  const saved = safe.at(-1)!.r.lost - safe[0].r.lost
  const tallest = Math.max(...list.map((v) => v.r.value))
  const anyOf = (test: (v: Result) => boolean) => list.some(test)
  const row = (label: string, value: (r: Outcome) => number, shown = true) => {
    if (!shown) return null
    return (
      <tr>
        <th scope="row">{label}</th>
        {list.map((v) => (
          <td key={v.name}>{cell(value(v.r))}</td>
        ))}
      </tr>
    )
  }
  return (
    <>
      <section className="accountPanel surface pensionStarts folioTop">
        <h2>
          {s.years}년 뒤 {settled ? '모두 팔면 받는 돈' : '계좌 평가액'}
        </h2>
        <p className="pensionGap">
          {list.length < 2 ? (
            '포트폴리오를 하나 더 만들면 차이를 비교합니다.'
          ) : gap ? (
            <>
              이 가정에서는 {ranked[0].name}가 {ranked.at(-1)!.name}보다{' '}
              <b>{money(gap)} 더 남습니다.</b>
            </>
          ) : (
            '이 가정에서는 결과가 모두 같습니다.'
          )}
        </p>
        <ul>
          {list.map((v) => {
            const value = final(v)
            const grown = value - v.r.paid
            return (
              <li key={v.name}>
                <Title v={v} />
                <b>{money(value)}</b>
                <div className="pensionBar" aria-hidden="true">
                  <i
                    style={{
                      width: (100 * Math.min(value, v.r.paid)) / peak + '%',
                    }}
                  />
                  {grown > 0 && (
                    <i style={{ width: (100 * grown) / peak + '%' }} />
                  )}
                </div>
                <span>
                  <span className="pensionOwn">
                    넣은 돈 {shortWon(v.r.paid)}원
                  </span>
                  <span className="pensionGrown">
                    {grown < -0.5 ? '줄어든 돈' : '불어난 돈'}{' '}
                    {shortWon(Math.abs(grown))}원
                  </span>
                </span>
                <button
                  className="link"
                  aria-label={`구성 바꾸기: 포트폴리오 ${v.name}`}
                  onClick={() => edit(v.at)}
                >
                  <Pencil size={14} />
                  구성 바꾸기
                </button>
              </li>
            )
          })}
        </ul>
        <p>
          {settled
            ? '배당세와 이자세, 팔 때 내는 양도소득세를 모두 뺀 금액입니다. 지금 물가가 아니라 그때의 금액입니다.'
            : list
                .filter((v) => v.r.limitYear !== null)
                .map(
                  (v) =>
                    `${v.name}는 ${v.r.limitYear}년째에 배당·이자가 한 해 2,000만원을 넘습니다. `,
                )
                .join('') +
              '이때부터는 다른 소득에 따라 세금이 달라져, 모두 팔기 전 금액으로 비교합니다.'}
        </p>
      </section>
      <section className="accountPanel surface">
        <h2>해마다 평가액</h2>
        <PortfolioChart
          lines={list.map((v) => ({ ...v, path: v.r.path }))}
          start={10_000 * s.initial}
          monthly={10_000 * s.monthly}
        />
      </section>
      <section className="accountPanel surface pensionStarts folioDrop">
        <h2>{s.years}년 뒤 하락장이 오면</h2>
        <p className="pensionGap">
          {list.length > 1 && saved >= 0.5 ? (
            <>
              {safe[0].name}는 {safe.at(-1)!.name}보다{' '}
              <b>{money(saved)} 덜 잃습니다.</b>
            </>
          ) : (
            '돈이 가장 많이 모인 때에 종목별로 정한 만큼 떨어진 경우입니다.'
          )}
        </p>
        <ul>
          {list.map((v) => {
            const left = v.r.value - v.r.lost
            return (
              <li key={v.name}>
                <Title v={v} />
                <b>−{money(v.r.lost)}</b>
                <div className="pensionBar" aria-hidden="true">
                  <i style={{ width: (100 * left) / tallest + '%' }} />
                  {v.r.lost > 0 && (
                    <i style={{ width: (100 * v.r.lost) / tallest + '%' }} />
                  )}
                </div>
                <span>
                  <span className="pensionOwn">남는 돈 {shortWon(left)}원</span>
                  <span className="pensionGrown">
                    잃는 돈 {percent(v.r.value ? v.r.lost / v.r.value : 0)}
                  </span>
                </span>
                <span className="pensionFirst">
                  {v.r.lost < 0.5
                    ? '떨어지지 않음'
                    : left < 0.5
                      ? '회복할 돈이 없음'
                      : `회복하려면 ${percent(v.r.lost / left)} 올라야 함`}
                </span>
              </li>
            )
          })}
        </ul>
        <p>
          모든 종목이 정한 낙폭만큼 한꺼번에 떨어진다고 봅니다. 낙폭은 가정이며
          실제로는 더 크게 떨어질 수 있습니다.
        </p>
      </section>
      <section className="accountPanel surface">
        <h2>배당과 세금 비교</h2>
        <div className="table folioTable">
          <table>
            <thead>
              <tr>
                <td />
                {list.map((v) => (
                  <th key={v.name} scope="col" style={{ color: v.color }}>
                    <span aria-hidden="true">{v.dot}</span> {v.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {row('마지막 해 월 배당·이자(세후)', (r) => r.monthlyIncome)}
              {row('팔기 전 평가액', (r) => r.value)}
              {row('배당에서 뗀 세금', (r) => r.dividendTax)}
              {row(
                '이자에서 뗀 세금',
                (r) => r.interestTax,
                anyOf((v) => v.r.interestTax > 0),
              )}
              {row(
                '비중 맞추며 낸 세금',
                (r) => r.rebalanceTax,
                anyOf((v) => v.p.rebalance),
              )}
              {settled && row('모두 팔 때 내는 세금', (r) => r.capitalTax)}
            </tbody>
          </table>
        </div>
        <p>
          단위는 원입니다. 받은 배당과 이자는 같은 종목에 다시 넣는다고
          계산했습니다.
        </p>
      </section>
      <section className="accountPanel surface">
        <h2>비중은 이렇게 달라집니다</h2>
        <ul className="folioWeights">
          {list.map((v) => (
            <li key={v.name}>
              <Title v={v} />
              <span>
                {v.p.rebalance
                  ? `해마다 맞춰 ${s.years}년 뒤에도 비슷합니다: `
                  : `${s.years}년 뒤: `}
                {v.r.weights
                  .map((w) => `${nameOf(w.id)}\u00a0${percent(w.share)}`)
                  .join(' · ')}
              </span>
            </li>
          ))}
        </ul>
        <p>
          새로 넣는 돈은 늘 처음 비중대로 삽니다. 매년 같은 수익률을 가정하므로,
          비중을 맞춰 오르내림을 줄이는 효과는 여기에 나타나지 않습니다.
        </p>
      </section>
      <section className="accountPanel surface">
        <h2>이 수익률로 은퇴 계획 세우기</h2>
        <p>
          {s.years}년 동안 배당세와 비중 맞추는 세금을 뺀 결과를 연 수익률
          하나로 바꿨습니다. 은퇴 계획의 모으는 동안 수익률에 넣으며, 나이와
          금액은 그대로 둡니다. 정한 가정에서 나온 값이라 전망이 아닙니다.
        </p>
        <ul className="fireWays folioRates">
          {list.map((v) => {
            const { rate, open } = portfolioRate(s, v.r)
            const from = `포트폴리오 ${v.name}`
            return (
              <li key={v.name}>
                <Title v={v} />
                <span>
                  <b>{rate === null ? '넣을 수 없습니다' : `연 ${rate}%`}</b>
                  <small>
                    {rate === null
                      ? '은퇴 계획은 연 −20~20%만 받습니다'
                      : open
                        ? '종합과세로 더 낼 세금은 빠짐'
                        : '팔 때 세금을 내기 전'}
                  </small>
                </span>
                {rate !== null && (
                  <div>
                    <button
                      aria-label={`${from}: 경제적 자유`}
                      onClick={() => use('fire', rate, from)}
                    >
                      경제적 자유
                      <ChevronRight size={15} />
                    </button>
                    <button
                      aria-label={`${from}: 인생 타임라인`}
                      onClick={() => use('life', rate, from)}
                    >
                      인생 타임라인
                      <ChevronRight size={15} />
                    </button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </section>
    </>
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
          KR-PORTFOLIO-2026.1 · 2026-12-23 확인. 2026년 세법이 끝까지 그대로라고
          가정합니다. 직접 정한 값으로 비교하며, 어떤 구성이 더 낫다고 권하는
          화면이 아닙니다.
        </p>
        <h3>투자와 배당</h3>
        <p>
          처음 넣는 돈은 시작일에, 매월 투자금은 월말에 정한 비중대로 삽니다.
          배당은 연 배당률의 1/12을 매월 말 가격에 곱하고 미국 세금 15%를 뺀 뒤
          같은 종목에 다시 넣습니다. 예금 이자는 매달 받고 15.4%를 뺍니다.
          환율은 그대로라고 봅니다.
        </p>
        <h3>팔 때 세금</h3>
        <p>
          국내 증권사 일반계좌에서 미국 상장 회사형 ETF와 주식을 가진 경우로,
          수익에서 한 해 250만원을 뺀 나머지에 22%를 매깁니다. 다른 금융소득과
          주식 양도손익은 없다고 봅니다. 배당과 이자가 한 해 2,000만원을 넘으면
          종합과세 대상이라 세후 금액을 계산하지 않습니다.
        </p>
        <h3>비중 맞추기</h3>
        <p>
          고른 경우 12개월마다 비중이 커진 종목을 팔아 작아진 종목을 삽니다.
          그때 생긴 양도소득세는 판 돈에서 바로 떼어 둡니다. 한 해 이익이
          250만원 이하면 세금이 없어, 해마다 나눠 파는 쪽의 세금 합계가 더 적을
          수도 있습니다. 마지막 해에는 모두 팔기 때문에 따로 맞추지 않습니다.
        </p>
        <h3>계산하지 않는 것</h3>
        <p>
          ETF 안에서 겹치는 기업, 보수, 거래 수수료, 환전 비용은 반영하지
          않습니다. 겹치는 기업을 보려면 ETF 구성 종목 자료의 이용 권한이
          필요합니다. 보수는 가격수익률을 그만큼 낮춰 반영하세요.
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
