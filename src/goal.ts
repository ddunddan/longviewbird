import { lastAge } from './fire.ts'
import { policy } from './tax.ts'
import { gainsTax, leastMonthly, monthlyFactor, mostMonthly } from './wallet.ts'

/** Amounts are typed in 만원 and calculated in won. */
export type Goal = {
  goal: number
  age: number
  value: number
  monthly: number
  raise: number // % a year
  growth: number
}
export const goalPolicy = 'KR-GOAL-2027.1'
export const example: Goal = {
  goal: 10_000,
  age: 30,
  value: 1000,
  monthly: 100,
  raise: 0,
  growth: 5,
}

export function goalIssue(p: Goal) {
  const whole = (n: number, lo: number, hi: number) =>
    Number.isInteger(n) && n >= lo && n <= hi
  if (!whole(p.goal, 100, 1_000_000))
    return '목표 금액은 100~1,000,000만원의 정수로 입력하세요. 1억원은 10,000만원입니다.'
  if (!whole(p.age, 0, 80)) return '지금 나이는 0~80세의 정수로 입력하세요.'
  if (!whole(p.value, 0, 1_000_000) || !whole(p.monthly, 0, mostMonthly))
    return '모아 둔 돈은 0~1,000,000만원, 매월 투자금은 0~10,000만원의 정수로 입력하세요.'
  if (!(p.value + p.monthly))
    return '모아 둔 돈이나 매월 투자금 중 하나는 입력하세요.'
  if (!Number.isFinite(p.raise) || p.raise < 0 || p.raise > 20)
    return '매년 늘리는 비율은 0~20%로 입력하세요.'
  if (!Number.isFinite(p.growth) || p.growth < -20 || p.growth > 20)
    return '연 수익률은 −20~20% 사이로 입력하세요.'
  return ''
}

type Point = { value: number; paid: number }
/** What is left after selling everything in one day. */
export const afterTax = ({ value, paid }: Point) =>
  value - gainsTax * Math.max(0, value - paid - policy.exemption)

/** Month-end deposits from today until the age of 100. */
function grow(p: Goal) {
  const factor = monthlyFactor(p.growth)
  let value = 10_000 * p.value
  let paid = value
  const path: Point[] = [{ value, paid }]
  for (let month = 0; month < 12 * (lastAge - p.age); month++) {
    const deposit =
      10_000 * p.monthly * (1 + p.raise / 100) ** Math.floor(month / 12)
    value = value * factor + deposit
    paid += deposit
    path.push({ value, paid })
  }
  return path
}
/** First month with this much won, or null when it never comes. */
function first(path: Point[], won: number, of = (q: Point) => q.value) {
  const month = path.findIndex((q) => of(q) >= won - 0.5)
  return month < 0 ? null : month
}

const marks = [5000, 10_000, 30_000, 50_000, 100_000]
export function runGoal(p: Goal) {
  const issue = goalIssue(p)
  if (issue) throw Error(issue)
  const path = grow(p)
  const won = 10_000 * p.goal
  const months = first(path, won)
  const twice = months === null ? null : first(path, 2 * won)
  const at = months ?? path.length - 1
  return {
    months,
    // The month in which the goal is left even after the tax on selling.
    netMonths: first(path, won, afterTax),
    twice,
    ...path[at],
    net: afterTax(path[at]),
    // Enough of the way beyond the goal to show the second stretch.
    path: path.slice(0, 1 + (months === null ? at : (twice ?? path.length))),
    marks: [...new Set([...marks, p.goal])]
      .filter((n) => n > p.value)
      .sort((a, b) => a - b)
      .map((goal) => {
        const month = first(path, 10_000 * goal)
        return { goal, months: month, ...path[month ?? path.length - 1] }
      }),
  }
}
export type GoalResult = ReturnType<typeof runGoal>
const monthsOf = (p: Goal) => first(grow(p), 10_000 * p.goal)

/** Smallest whole 만원 a month that arrives within these months. */
export const monthlyFor = (p: Goal, months: number) =>
  leastMonthly((monthly) => {
    const at = monthsOf({ ...p, monthly })
    return at !== null && at <= months
  })

/** The deposit each deadline takes, for deadlines before the age of 100. */
export const deadlines = (p: Goal) =>
  [3, 5, 7, 10, 15, 20]
    .filter((years) => p.age + years <= lastAge)
    .map((years) => ({ years, monthly: monthlyFor(p, 12 * years) }))

export const more = (p: Goal) =>
  [10, 30, 50]
    .filter((n) => p.monthly + n <= mostMonthly)
    .map((n) => ({
      add: n,
      monthly: p.monthly + n,
      months: monthsOf({ ...p, monthly: p.monthly + n }),
    }))

/** Same deposits with a lower or higher rate, and with no return at all. */
export function goalCases(p: Goal, spread = 2) {
  const move = (step: number) =>
    Math.max(-20, Math.min(20, Number((p.growth + step).toFixed(4))))
  return (
    [
      ['불어나지 않으면', 0],
      ['비관', move(-spread)],
      ['보통', p.growth],
      ['낙관', move(spread)],
    ] as const
  ).map(([name, growth]) => ({
    name,
    growth,
    months: monthsOf({ ...p, growth }),
  }))
}
