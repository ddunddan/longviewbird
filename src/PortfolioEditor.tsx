import {
  ChevronDown,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { assets, capWeight, isKorean } from './demo'
import { funds } from './themeCatalog'
import {
  cash,
  defaultRate,
  itemIssue,
  maxHoldings,
  maxItems,
  nameOf,
  names,
  type Portfolio,
  type Rate,
  type Studio,
} from './portfolio'
import { RateGuide } from './RateGuide'
import { Field } from './Field'

const groups: [string, [string, string][]][] = [
  [
    '예시 종목',
    Object.entries(assets)
      .filter(([id]) => !isKorean(id))
      .map(([id, a]) => [id, a[0]]),
  ],
  [
    '테마 ETF',
    funds
      .filter((f) => !Object.hasOwn(assets, f.ticker))
      .map((f) => [f.ticker, f.theme.name]),
  ],
  ['현금', [[cash, '원화 예금']]],
]

export function PortfolioEditor({
  s,
  set,
  at,
  select,
  open,
  expand,
  reset,
}: {
  s: Studio
  set: (s: Studio) => void
  at: number
  select: (i: number) => void
  open: boolean
  expand: (v: boolean) => void
  reset: () => void
}) {
  const p = s.items[at]
  const { holdings } = p
  const total = holdings.reduce((n, h) => n + h.weight, 0)
  const problem = itemIssue(p, s.rates)
  const change = (next: Partial<Portfolio>) =>
    set({
      ...s,
      items: s.items.map((v, i) => (i === at ? { ...v, ...next } : v)),
    })
  const rate = (id: string, next: Partial<Rate>) =>
    set({ ...s, rates: { ...s.rates, [id]: { ...s.rates[id], ...next } } })
  const used = [...new Set(s.items.flatMap((v) => v.holdings.map((h) => h.id)))]
  return (
    <details
      className="accountInputs surface"
      open={open}
      onToggle={(e) => expand(e.currentTarget.open)}
    >
      <summary>
        <SlidersHorizontal size={17} />
        구성과 가정
        <ChevronDown size={17} />
      </summary>
      <div className="accountFields">
        <h2>모두 같은 조건</h2>
        <div className="accountPair">
          <Field
            name="처음 넣는 돈"
            unit="만원"
            value={s.initial}
            update={(initial) => set({ ...s, initial })}
          />
          <Field
            name="매월 투자"
            unit="만원"
            value={s.monthly}
            update={(monthly) => set({ ...s, monthly })}
          />
        </div>
        <Field
          name="투자 기간"
          unit="년"
          value={s.years}
          update={(years) => set({ ...s, years })}
        />
        <h2>포트폴리오 구성</h2>
        <div className="folioTabs">
          <div className="seg" role="group" aria-label="고칠 포트폴리오">
            {s.items.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={i === at}
                onClick={() => select(i)}
              >
                {names[i]}
              </button>
            ))}
          </div>
          {s.items.length < maxItems && (
            <button
              type="button"
              onClick={() => {
                // Start from a copy, so only the difference has to be typed.
                set({
                  ...s,
                  items: [
                    ...s.items,
                    { ...p, holdings: holdings.map((h) => ({ ...h })) },
                  ],
                })
                select(s.items.length)
              }}
            >
              <Plus size={15} />
              추가
            </button>
          )}
        </div>
        <div className="folioHoldings">
          {holdings.map((h, i) => (
            <div key={h.id}>
              <b>{nameOf(h.id)}</b>
              <Field
                bare
                name={`${names[at]} ${nameOf(h.id)} 비중`}
                unit="%"
                whole
                value={h.weight}
                update={(typed) => {
                  const weight = capWeight(
                    typed,
                    holdings.filter((_, j) => j !== i).map((v) => v.weight),
                  )
                  change({
                    holdings: holdings.map((v, j) =>
                      j === i ? { ...v, weight } : v,
                    ),
                  })
                }}
              />
              <button
                type="button"
                className="bare"
                aria-label={`${nameOf(h.id)} 빼기`}
                onClick={() =>
                  change({ holdings: holdings.filter((_, j) => j !== i) })
                }
              >
                <X size={17} />
              </button>
            </div>
          ))}
          <div className="folioTotal">
            <button
              type="button"
              className="link"
              disabled={!holdings.length}
              onClick={() =>
                change({
                  holdings: holdings.map((h, i) => ({
                    ...h,
                    weight:
                      Math.floor(100 / holdings.length) +
                      (i < 100 % holdings.length ? 1 : 0),
                  })),
                })
              }
            >
              균등 배분
            </button>
            <span>합계 {Number.isFinite(total) ? total : '—'}%</span>
          </div>
        </div>
        {holdings.length < maxHoldings && (
          <select
            aria-label="종목 추가"
            value=""
            onChange={(e) => {
              const id = e.target.value
              const left = Number.isFinite(total) ? Math.max(0, 100 - total) : 0
              set({
                ...s,
                rates: { ...s.rates, [id]: s.rates[id] ?? defaultRate(id) },
                items: s.items.map((v, i) =>
                  i === at
                    ? { ...v, holdings: [...holdings, { id, weight: left }] }
                    : v,
                ),
              })
            }}
          >
            <option value="">종목 추가</option>
            {groups.map(([label, list]) => (
              <optgroup key={label} label={label}>
                {list
                  .filter(([id]) => !holdings.some((h) => h.id === id))
                  .map(([id, name]) => (
                    <option key={id} value={id}>
                      {id === cash ? name : `${id} · ${name}`}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        )}
        {problem && <p role="alert">{problem}</p>}
        <label className="accountCheck">
          <input
            type="checkbox"
            checked={p.rebalance}
            onChange={(e) => change({ rebalance: e.target.checked })}
          />
          해마다 팔고 사서 처음 비중으로 맞추기
        </label>
        {s.items.length > 1 && (
          <button
            type="button"
            onClick={() => {
              set({ ...s, items: s.items.filter((_, i) => i !== at) })
              select(Math.max(0, at - 1))
            }}
          >
            포트폴리오 {names[at]} 빼기
          </button>
        )}
        <h2>종목별 가정</h2>
        <div className="folioRates">
          <div aria-hidden="true">
            <span />
            <span>
              연 가격
              <br />
              수익률
            </span>
            <span>
              연 배당
              <br />
              ·이자
            </span>
            <span>
              하락장
              <br />
              낙폭
            </span>
          </div>
          {used.map((id) => {
            const r = s.rates[id]
            const saved = id === cash
            return (
              <div key={id}>
                <b>{nameOf(id)}</b>
                {saved ? (
                  <span className="folioNone">—</span>
                ) : (
                  <Field
                    bare
                    name={`${id} 연 가격수익률`}
                    unit="%"
                    value={r.price}
                    update={(price) => rate(id, { price })}
                  />
                )}
                <Field
                  bare
                  name={saved ? '예금 연 이자율' : `${id} 연 배당률`}
                  unit="%"
                  value={r.dividend}
                  update={(dividend) => rate(id, { dividend })}
                />
                {saved ? (
                  <span className="folioNone">—</span>
                ) : (
                  <Field
                    bare
                    name={`${id} 하락장 낙폭`}
                    unit="%"
                    value={r.drop}
                    update={(drop) => rate(id, { drop })}
                  />
                )}
              </div>
            )
          })}
        </div>
        <p>
          예시는 모든 주식을 배당 포함 연 7%로 같게 두었습니다. 어느 종목이 더
          오를지, 하락장에 얼마나 떨어질지는 직접 정하세요. 실제 수익률이나
          전망이 아닙니다.
        </p>
        <RateGuide dividends />
        <button type="button" onClick={reset}>
          <RotateCcw size={15} />
          투자 시뮬레이터 조건으로 초기화
        </button>
      </div>
    </details>
  )
}
