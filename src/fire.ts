import { policy } from './tax.ts'
import { gainsTax, monthlyFactor, wallet } from './wallet.ts'

/** Amounts are typed in 만원 and calculated in won. */
export type Fire = {
  age: number
  initial: number
  monthly: number
  raise: number // % a year
  growth: number
  spend: number // a month, after tax
  income: number // a month, after tax, from incomeAge
  incomeAge: number
  rate: number // % of the target withdrawn in a year
  after: number // growth once withdrawals start
}
export const example: Fire = {
  age: 30,
  initial: 3000,
  monthly: 150,
  raise: 3,
  growth: 5,
  spend: 250,
  income: 80,
  incomeAge: 65,
  rate: 4,
  after: 4,
}
export const lastAge = 100
const mostMonthly = 10_000

export function fireIssue(p: Fire) {
  const whole = (n: number, lo: number, hi: number) =>
    Number.isInteger(n) && n >= lo && n <= hi
  const rate = (n: number, lo: number, hi: number) =>
    Number.isFinite(n) && n >= lo && n <= hi
  if (!whole(p.age, 0, 80)) return '지금 나이는 0~80세의 정수로 입력하세요.'
  if (!whole(p.initial, 0, 1_000_000) || !whole(p.monthly, 0, mostMonthly))
    return '모아 둔 투자금은 0~1,000,000만원, 매월 투자금은 0~10,000만원의 정수로 입력하세요.'
  if (!(p.initial + p.monthly))
    return '모아 둔 투자금이나 매월 투자금 중 하나는 입력하세요.'
  if (!rate(p.raise, 0, 20)) return '매년 늘리는 비율은 0~20%로 입력하세요.'
  if (!rate(p.growth, -20, 20) || !rate(p.after, -20, 20))
    return '연 수익률은 −20~20% 사이로 입력하세요.'
  if (!whole(p.spend, 1, 10_000))
    return '매달 쓸 돈은 1~10,000만원의 정수로 입력하세요.'
  if (!whole(p.income, 0, 10_000) || !whole(p.incomeAge, 0, lastAge))
    return '연금 등 월 수입은 0~10,000만원, 받기 시작하는 나이는 0~100세의 정수로 입력하세요.'
  if (!rate(p.rate, 1, 10)) return '인출률은 1~10%로 입력하세요.'
  return ''
}

/** Yearly sale that leaves `net` won after tax on the gain inside it. */
export function sale(net: number, gainShare: number) {
  if (net * gainShare <= policy.exemption) return net
  return (net - gainsTax * policy.exemption) / (1 - gainsTax * gainShare)
}

/** What stopping work in this month takes, given the gain inside the assets. */
function goal(p: Fire, month: number, gainShare: number) {
  const spend = 120_000 * p.spend
  const income = 120_000 * p.income
  const wait = Math.max(0, 12 * (p.incomeAge - p.age) - month)
  const all = sale(spend, gainShare)
  const rest = Math.max(0, spend - income)
  const less = sale(rest, gainShare)
  const pot = (yearly: number) => (yearly * 100) / p.rate
  // Until the income starts, the part it will cover is saved separately.
  const bridge = ((all - less) * wait) / 12
  // With a long wait it is cheaper to plan without the income at all.
  const ignored = income > 0 && pot(less) + bridge > pot(all)
  return {
    target: Math.round(ignored ? pot(all) : pot(less) + bridge),
    spend,
    income: ignored ? 0 : spend - rest,
    tax: ignored ? all - spend : less - rest,
    yearly: ignored ? all : less,
    bridge: ignored ? 0 : bridge,
    ignored,
  }
}

const gain = (value: number, cost: number) =>
  value > 0 ? Math.max(0, 1 - cost / value) : 0

/** Month-end deposits until the assets cover the target of that month. */
function save(p: Fire) {
  const end = 12 * (lastAge - p.age)
  const grow = monthlyFactor(p.growth)
  const saved = wallet(10_000 * p.initial)
  const path = [saved.value]
  const targets: number[] = []
  for (let month = 0; ; month++) {
    const parts = goal(p, month, gain(saved.value, saved.cost))
    targets.push(parts.target)
    const done = saved.value >= parts.target - 0.5
    if (done || month === end)
      return { months: done ? month : null, saved, parts, path, targets }
    const deposit =
      10_000 * p.monthly * (1 + p.raise / 100) ** Math.floor(month / 12)
    saved.grow(grow)
    saved.add(deposit)
    path.push(saved.value)
  }
}

/** Spend from the assets each month, paying the year's gains tax at year end. */
function spendDown(p: Fire, from: number, saved: ReturnType<typeof wallet>) {
  const end = 12 * (lastAge - p.age)
  const grow = monthlyFactor(p.after)
  const path: number[] = []
  for (let month = from; month < end; month++) {
    const paid = month >= 12 * (p.incomeAge - p.age) ? p.income : 0
    const need = 10_000 * Math.max(0, p.spend - paid)
    if (saved.value < need - 0.5) return { path, emptyAt: month }
    saved.take(need)
    saved.grow(grow)
    if ((month - from) % 12 === 11 && saved.settle() > 0)
      return { path: [...path, 0], emptyAt: month + 1 }
    path.push(saved.value)
  }
  return { path, emptyAt: null }
}

/** Check the issue first. Months count from now; index 0 is today. */
export function runFire(p: Fire) {
  const issue = fireIssue(p)
  if (issue) throw Error(issue)
  const { months, saved, parts, path, targets } = save(p)
  const { value, cost } = saved
  const later =
    months === null ? { path: [], emptyAt: null } : spendDown(p, months, saved)
  return {
    months,
    value,
    paid: cost,
    target: parts.target,
    parts,
    path: [...path, ...later.path],
    targets,
    emptyAt: later.emptyAt,
  }
}
export type FireResult = ReturnType<typeof runFire>

/** Smallest whole 만원 a month that arrives by the given month. */
export function monthlyFor(p: Fire, month: number) {
  const arrives = (monthly: number) => {
    if (!(p.initial + monthly)) return false
    const at = save({ ...p, monthly }).months
    return at !== null && at <= month
  }
  if (!arrives(mostMonthly)) return null
  let low = 0
  let high = mostMonthly
  while (low < high) {
    const middle = Math.floor((low + high) / 2)
    if (arrives(middle)) high = middle
    else low = middle + 1
  }
  return high
}

/** One change at a time, with the month it leads to. */
export function levers(p: Fire) {
  const now = save(p).months
  if (now === 0) return []
  const list: { name: string; change: Partial<Fire> }[] = [10, 30]
    .filter((n) => p.monthly + n <= mostMonthly)
    .map((n) => ({
      name: `매달 ${n}만원 더 넣으면`,
      change: { monthly: p.monthly + n },
    }))
  const cut = Math.max(10, Math.round(p.spend / 100) * 10)
  if (p.spend > cut)
    list.push({
      name: `쓸 돈을 매달 ${cut}만원 줄이면`,
      change: { spend: p.spend - cut },
    })
  const changed = list.map((l) => ({
    ...l,
    months: save({ ...p, ...l.change }).months,
  }))
  // Without a date of its own, the plan is asked to arrive by 60 or in 10 years.
  const goals =
    now === null
      ? [{ name: '', month: 12 * Math.max(60 - p.age, 10) }]
      : [5, 10]
          .filter((n) => now > 12 * n)
          .map((n) => ({ name: `${n}년 앞당기려면`, month: now - 12 * n }))
  const needed = goals.flatMap(({ name, month }) => {
    const monthly = monthlyFor(p, month)
    if (monthly === null || monthly <= p.monthly) return []
    return [
      {
        name: name || `${p.age + month / 12}세에 도달하려면`,
        change: { monthly },
        months: save({ ...p, monthly }).months,
      },
    ]
  })
  return [...changed, ...needed]
}

/** Highest lower rate, in tenths, whose target lasts until 100. */
export function lastingRate(p: Fire) {
  if (runFire(p).emptyAt === null) return null
  for (let n = Math.ceil(p.rate * 10) - 1; n >= 10; n--) {
    const r = runFire({ ...p, rate: n / 10 })
    if (r.months !== null && r.emptyAt === null) return n / 10
  }
  return null
}

/** Same plan with both growth assumptions moved together. */
export function fireCases(p: Fire, spread = 2) {
  return [
    ['비관', -spread],
    ['보통', 0],
    ['낙관', spread],
  ].map(([name, step]) => {
    const move = (n: number) =>
      Math.max(-20, Math.min(20, Number((n + Number(step)).toFixed(4))))
    const plan = { ...p, growth: move(p.growth), after: move(p.after) }
    return { name: String(name), plan, result: runFire(plan) }
  })
}
