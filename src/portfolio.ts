import {
  assets,
  isExample,
  isKorean,
  label,
  type Plan,
  detailOf,
  twinOf,
  yearsOf,
} from './demo.ts'
import { findFund } from './themeCatalog.ts'
import { policy } from './tax.ts'
import { gainsTax } from './wallet.ts'

export const cash = 'CASH'
export type Rate = {
  price: number // % a year, dividends left out
  dividend: number // % a year before tax; interest for cash
  drop: number // % lost in the assumed crash
}
export type Portfolio = {
  holdings: { id: string; weight: number }[]
  rebalance: boolean
}
/** Amounts are typed in 만원 and calculated in won. */
export type Studio = {
  initial: number
  monthly: number
  years: number
  items: Portfolio[]
  rates: Record<string, Rate>
}
export const names = ['A', 'B', 'C']
export const maxItems = names.length
export const maxHoldings = 5
const usTax = Number(policy.withholdingRate)
// Korean withholding on deposit interest: 14% and local income tax of 1.4%.
const interestTax = 0.154

export const isKnown = (id: string) =>
  // Taxes here are those of funds listed in the US.
  !isKorean(id) && (id === cash || isExample(id) || !!findFund(id))
export const nameOf = (id: string) => (id === cash ? '예금' : label(id))

/**
 * Starting assumptions. Every stock returns the same 7% including dividends,
 * so the example never picks a winner; only the split and the swings differ.
 */
export function defaultRate(id: string): Rate {
  if (id === cash) return { price: 0, dividend: 2.5, drop: 0 }
  if (!isExample(id)) return { price: 7, dividend: 0, drop: 50 }
  const dividend = Number((assets[id][4] * 100).toFixed(2))
  return {
    price: Number((7 - dividend).toFixed(2)),
    dividend,
    drop: Math.min(90, 5 * Math.round(8 * assets[id][3])),
  }
}

const of = (...pairs: [string, number][]): Portfolio => ({
  holdings: pairs.map(([id, weight]) => ({ id, weight })),
  rebalance: false,
})
/** The current plan as A, next to two simple alternatives. A Korean fund is
 * replaced by the US fund with the same index. */
export function begin(plan: Plan): Studio {
  const holdings: Portfolio['holdings'] = []
  const source = new Map<string, string>()
  for (const { id, weight } of plan.holdings) {
    const like = isKorean(id) ? twinOf(id) : id
    const known = holdings.find((h) => h.id === like)
    if (known) known.weight += weight
    else holdings.push({ id: like, weight })
    if (!source.has(like)) source.set(like, id)
  }
  const single = holdings.length === 1 && holdings[0].id === 'VOO'
  const items = [
    { holdings, rebalance: false },
    single ? of(['VOO', 60], ['QQQ', 40]) : of(['VOO', 100]),
    of(['VOO', 50], ['SCHD', 30], [cash, 20]),
  ]
  const detail = detailOf(plan)
  const rates = Object.fromEntries(
    items.flatMap((p) =>
      p.holdings.map(({ id }) => {
        const own = detail?.rates[source.get(id) ?? id]
        const base = defaultRate(id)
        // Dividends above the range here stay at the example value.
        return [id, own && own.dividend <= 20 ? { ...base, ...own } : base]
      }),
    ),
  )
  return {
    initial: plan.initial,
    monthly: plan.monthly,
    years: yearsOf(plan),
    items,
    rates,
  }
}

/** Conditions shared by every portfolio. */
export function studioIssue(s: Studio) {
  const whole = (n: number, lo: number, hi: number) =>
    Number.isInteger(n) && n >= lo && n <= hi
  if (!whole(s.initial, 0, 100_000) || !whole(s.monthly, 0, 100_000))
    return '처음 넣는 돈과 매월 투자금은 각각 0~100,000만원의 정수로 입력하세요.'
  if (!(s.initial + s.monthly))
    return '처음 넣는 돈이나 매월 투자금 중 하나는 입력하세요.'
  if (!whole(s.years, 1, 40)) return '투자 기간은 1~40년의 정수로 입력하세요.'
  return ''
}
export function itemIssue(p: Portfolio, rates: Studio['rates']) {
  const { holdings } = p
  if (!holdings.length) return '종목을 하나 이상 넣으세요.'
  if (
    holdings.length > maxHoldings ||
    new Set(holdings.map((h) => h.id)).size !== holdings.length ||
    holdings.some((h) => !isKnown(h.id))
  )
    return '서로 다른 종목을 5개까지 넣으세요.'
  const wrong = holdings.find(
    (h) => !Number.isInteger(h.weight) || h.weight < 1,
  )
  if (wrong) return `${nameOf(wrong.id)} 비중을 1 이상의 정수로 입력하세요.`
  const total = holdings.reduce((n, h) => n + h.weight, 0)
  if (total !== 100) return `비중 합계가 ${total}%입니다. 100%로 맞춰 주세요.`
  const between = (n: number, lo: number, hi: number) =>
    Number.isFinite(n) && n >= lo && n <= hi
  for (const { id } of holdings) {
    const r = rates[id]
    if (
      !r ||
      !between(r.price, -50, 50) ||
      !between(r.dividend, 0, 20) ||
      !between(r.drop, 0, 100)
    )
      return `${nameOf(id)} 가정을 확인하세요. 가격 −50~50%, 배당·이자 0~20%, 하락 0~100%입니다.`
  }
  return ''
}

/** Month-by-month result in won at an unchanged exchange rate. */
export function runPortfolio(s: Studio, p: Portfolio) {
  const issue = studioIssue(s) || itemIssue(p, s.rates)
  if (issue) throw Error(issue)
  const months = 12 * s.years
  const lots = p.holdings.map(({ id, weight }) => {
    const r = s.rates[id]
    const saved = id === cash
    return {
      id,
      weight: weight / 100,
      drop: r.drop / 100,
      saved,
      grow: saved ? 1 : (1 + r.price / 100) ** (1 / 12),
      // Interest compounds monthly to the yearly rate before tax. Dividends pay
      // a twelfth of the yearly yield on the month-end price.
      pay: saved
        ? (1 + r.dividend / 100) ** (1 / 12) - 1
        : r.dividend / 100 / 12,
      value: 0,
      cost: 0,
    }
  })
  const total = () => lots.reduce((n, l) => n + l.value, 0)
  const buy = (amount: number) => {
    for (const l of lots) {
      l.value += amount * l.weight
      l.cost += amount * l.weight
    }
  }
  const start = 10_000 * s.initial
  buy(start)
  const path = [start]
  let paid = start
  let dividendTax = 0
  let interestPaid = 0
  let rebalanceTax = 0
  let income = 0 // dividends and interest after tax
  let yearGross = 0
  let yearNet = 0
  let lastNet = 0
  let limitYear: number | null = null
  for (let month = 1; month <= months; month++) {
    for (const l of lots) {
      l.value *= l.grow
      const gross = l.value * l.pay
      const tax = gross * (l.saved ? interestTax : usTax)
      if (l.saved) interestPaid += tax
      else dividendTax += tax
      l.value += gross - tax
      l.cost += gross - tax
      yearGross += gross
      yearNet += gross - tax
    }
    buy(10_000 * s.monthly)
    paid += 10_000 * s.monthly
    if (month % 12 === 0) {
      if (yearGross > policy.incomeLimit + 1e-6) limitYear ??= month / 12
      income += yearNet
      lastNet = yearNet
      yearGross = yearNet = 0
      // The last year ends in the sale of everything instead.
      if (p.rebalance && month < months) rebalanceTax += rebalance(lots)
    }
    path.push(total())
  }
  const value = total()
  const cost = lots.reduce((n, l) => n + l.cost, 0)
  const capitalTax = gainsTax * Math.max(0, value - cost - policy.exemption)
  const lost = lots.reduce((n, l) => n + l.value * l.drop, 0)
  return {
    path,
    paid,
    value,
    dividendTax,
    interestTax: interestPaid,
    rebalanceTax,
    capitalTax,
    // Above the limit the tax depends on income this page does not know.
    takeHome: limitYear === null ? value - capitalTax : null,
    limitYear,
    income,
    monthlyIncome: lastNet / 12,
    lost,
    weights: lots.map((l) => ({
      id: l.id,
      share: value ? l.value / value : 0,
    })),
  }
}
export type Outcome = ReturnType<typeof runPortfolio>

type Lot = { weight: number; value: number; cost: number }
/** Sell back to the target weights, keeping the tax on the gain aside. */
export function rebalance(lots: Lot[]) {
  const value = lots.reduce((n, l) => n + l.value, 0)
  const sold = (l: Lot, tax: number) =>
    Math.max(0, l.value - l.weight * (value - tax))
  // More tax means more sold. Each step shrinks the error below 22%.
  let tax = 0
  for (let i = 0; i < 40; i++) {
    const gain = lots.reduce(
      (n, l) => (l.value ? n + sold(l, tax) * (1 - l.cost / l.value) : n),
      0,
    )
    tax = gainsTax * Math.max(0, gain - policy.exemption)
  }
  for (const l of lots) {
    const target = l.weight * (value - tax)
    if (l.value > target) l.cost *= target / l.value
    else l.cost += target - l.value
    l.value = target
  }
  return tax
}
