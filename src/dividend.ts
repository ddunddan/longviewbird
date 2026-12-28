import { policy } from './tax.ts'
import { leastMonthly, monthlyFactor, mostMonthly } from './wallet.ts'

/** Amounts are typed in 만원 and calculated in won. */
export type Dividend = {
  goal: number // a month, after withholding
  value: number
  monthly: number
  raise: number // % a year
  rate: number // yearly dividends as % of today's price, before tax
  growth: number // % a year the dividend per share rises
  price: number // % a year the share price rises
  place: 'us' | 'kr' // where the fund is listed
}
export const dividendPolicy = 'KR-DIVIDEND-2027.1'
// The example portfolios also assume 7% a year with dividends included.
export const example: Dividend = {
  goal: 100,
  value: 1000,
  monthly: 100,
  raise: 0,
  rate: 3.5,
  growth: 3.5,
  price: 3.5,
  place: 'us',
}
/** US withholding, or Korean income tax with its local part. */
export const taxOf = {
  us: Number(policy.withholdingRate),
  kr: 0.154,
} as const
export const longest = 60 // years
const after = 10 // years shown once the dividends are spent

export function dividendIssue(p: Dividend) {
  const whole = (n: number, lo: number, hi: number) =>
    Number.isInteger(n) && n >= lo && n <= hi
  const rate = (n: number, lo: number, hi: number) =>
    Number.isFinite(n) && n >= lo && n <= hi
  if (!whole(p.goal, 1, 10_000))
    return '받고 싶은 월 배당은 1~10,000만원의 정수로 입력하세요.'
  if (!whole(p.value, 0, 1_000_000) || !whole(p.monthly, 0, mostMonthly))
    return '모아 둔 투자금은 0~1,000,000만원, 매월 투자금은 0~10,000만원의 정수로 입력하세요.'
  if (!(p.value + p.monthly))
    return '모아 둔 투자금이나 매월 투자금 중 하나는 입력하세요.'
  if (!rate(p.raise, 0, 20)) return '매년 늘리는 비율은 0~20%로 입력하세요.'
  if (!rate(p.rate, 0.1, 20)) return '배당률은 0.1~20%로 입력하세요.'
  if (!rate(p.growth, -20, 20) || !rate(p.price, -20, 20))
    return '배당 성장률과 주가 상승률은 −20~20% 사이로 입력하세요.'
  return ''
}

/** The dividend yield on that month's price, as a fraction a year. */
const yieldAt = (p: Dividend, month: number) =>
  (p.rate / 100) * ((1 + p.growth / 100) / (1 + p.price / 100)) ** (month / 12)
/** Yearly dividends before tax that leave `goal` 만원 a month. */
const grossFor = (p: Dividend, goal = p.goal) =>
  (120_000 * goal) / (1 - taxOf[p.place])
/** What has to be invested in that month to be paid `goal` 만원 a month. */
export const needed = (p: Dividend, goal = p.goal, month = 0) =>
  grossFor(p, goal) / yieldAt(p, month)
/** Above this much a year the tax depends on income this page cannot know. */
export const overLimit = (p: Dividend, goal = p.goal) =>
  grossFor(p, goal) > policy.incomeLimit + 1e-6
/** The highest monthly amount that stays within the limit. */
export const limitNet = (place: Dividend['place']) =>
  (policy.incomeLimit * (1 - taxOf[place])) / 12

/** Reinvest every dividend and add the month-end deposit until it is enough. */
function save(p: Dividend, goal = p.goal) {
  const factor = monthlyFactor(p.price)
  const keep = 1 - taxOf[p.place]
  let value = 10_000 * p.value
  let paid = value
  let reinvested = 0
  const path: number[] = [] // the monthly dividend after tax
  for (let month = 0; ; month++) {
    path.push((value * yieldAt(p, month) * keep) / 12)
    const done = value >= needed(p, goal, month) - 0.5
    if (done || month === 12 * longest)
      return { months: done ? month : null, value, paid, reinvested, path }
    value *= factor
    const net = (value * yieldAt(p, month + 1) * keep) / 12
    const deposit =
      10_000 * p.monthly * (1 + p.raise / 100) ** Math.floor(month / 12)
    value += net + deposit
    reinvested += net
    paid += deposit
  }
}

export function runDividend(p: Dividend) {
  const issue = dividendIssue(p)
  if (issue) throw Error(issue)
  const { path, ...r } = save(p)
  const end = path.length - 1
  const last = path[end]
  // The shares stay as they are, so the income moves with the dividend.
  const later =
    r.months === null
      ? []
      : Array.from(
          { length: 12 * after },
          (_, i) => last * (1 + p.growth / 100) ** ((i + 1) / 12),
        )
  const full = [...path, ...later]
  const crossed = full.findIndex((net) => net > limitNet(p.place) + 1e-6)
  return {
    ...r,
    path: full,
    need: needed(p, p.goal, end),
    needNow: needed(p),
    gross: grossFor(p),
    tax: grossFor(p) - 120_000 * p.goal,
    yield: 100 * yieldAt(p, end),
    limitAt: crossed < 0 ? null : crossed,
  }
}
export type DividendResult = ReturnType<typeof runDividend>

/** Smallest whole 만원 a month that arrives within these months. */
export const monthlyFor = (p: Dividend, months: number) =>
  leastMonthly((monthly) => {
    const at = save({ ...p, monthly }).months
    return at !== null && at <= months
  })

/** One change at a time, with the month it leads to. */
export function ways(p: Dividend) {
  const now = save(p).months
  if (now === 0) return []
  const more = [10, 30, 50]
    .filter((n) => p.monthly + n <= mostMonthly)
    .map((n) => ({ name: `매달 ${n}만원 더 넣으면`, monthly: p.monthly + n }))
  const dates =
    now === null
      ? [10, 20, 30].map((n) => ({ name: `${n}년 안에 받으려면`, at: 12 * n }))
      : [5, 10]
          .filter((n) => now > 12 * n)
          .map((n) => ({ name: `${n}년 앞당기려면`, at: now - 12 * n }))
  const found = dates.flatMap(({ name, at }) => {
    const monthly = monthlyFor(p, at)
    return monthly === null || monthly <= p.monthly ? [] : [{ name, monthly }]
  })
  return [
    ...more.map((w) => ({ ...w, found: false })),
    ...found.map((w) => ({ ...w, found: true })),
  ].map((w) => ({ ...w, months: save({ ...p, monthly: w.monthly }).months }))
}

/** The same plan for the amounts people usually ask about. */
export const amounts = (p: Dividend) =>
  [...new Set([30, 50, 100, 200, 300, p.goal])]
    .sort((a, b) => a - b)
    .map((goal) => ({
      goal,
      need: needed(p, goal),
      months: save(p, goal).months,
      over: overLimit(p, goal),
    }))

/** Same plan with the price and the dividend rising slower or faster. */
export const dividendCases = (p: Dividend, spread = 2) =>
  (
    [
      ['비관', -spread],
      ['보통', 0],
      ['낙관', spread],
    ] as const
  ).map(([name, step]) => {
    const move = (n: number) =>
      Math.max(-20, Math.min(20, Number((n + step).toFixed(4))))
    const plan = { ...p, growth: move(p.growth), price: move(p.price) }
    return { name, plan, months: save(plan).months }
  })
