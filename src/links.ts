import { lastAge } from './fire.ts'
import { maxEvents, type Life, type LifeEvent } from './life.ts'
import type { Pension, PensionResult } from './pension.ts'
import type { Outcome, Studio } from './portfolio.ts'
import { runSplit, type Share, type Split } from './split.ts'
import { monthlyFactor } from './wallet.ts'

/** Deposits at the end of each month, as every retirement screen counts them. */
function grown(s: Studio, rate: number) {
  const factor = monthlyFactor(rate)
  let value = s.initial
  for (let month = 0; month < 12 * s.years; month++)
    value = value * factor + s.monthly
  return 10_000 * value
}
/**
 * The yearly rate that turns the same deposits into the same value before the
 * final sale, or null outside the range the retirement screens accept.
 */
export function matchingRate(s: Studio, value: number) {
  let [low, high] = [-20, 20]
  if (value < grown(s, low) || value > grown(s, high)) return null
  for (let i = 0; i < 50; i++) {
    const middle = (low + high) / 2
    if (grown(s, middle) < value) low = middle
    else high = middle
  }
  return Number(low.toFixed(2))
}

export const pensionName = '연금저축'
/** An after-tax pension as one steady monthly income with the same total. */
function incomeEvent(
  age: number,
  years: number,
  net: number,
): Omit<LifeEvent, 'id'> | null {
  const amount = Math.floor(net / (12 * years) / 10_000)
  if (age >= lastAge || amount < 1) return null
  return { name: pensionName, age, kind: 'income', amount, years }
}
export const pensionEvent = (p: Pension, r: PensionResult) =>
  incomeEvent(p.start, p.payout, r.net)
export const isPension = (e: LifeEvent) =>
  e.kind === 'income' && e.name === pensionName
/** Puts the pension in once; a second time replaces the first. */
export function withPension(p: Life, event: Omit<LifeEvent, 'id'>) {
  const old = p.events.find(isPension)
  if (!old && p.events.length >= maxEvents) return null
  const id = old?.id ?? Math.max(0, ...p.events.map((e) => e.id)) + 1
  const next = { ...event, id }
  return {
    ...p,
    events: old
      ? p.events.map((e) => (e === old ? next : e))
      : [...p.events, next],
  }
}
/** Rate of a portfolio result, with what it leaves out. */
export const portfolioRate = (s: Studio, r: Outcome) => ({
  rate: matchingRate(s, r.value),
  open: r.limitYear !== null,
})

/**
 * One split as a life plan: the pension becomes a monthly income and the rest
 * a general account. An ISA that ends up in the pension is not counted twice.
 */
export function splitLife(s: Split, p: Share, old: Life, fresh: boolean) {
  const r = runSplit(s, p)
  const kept = fresh
    ? []
    : old.events.filter((e) => !isPension(e) && e.age >= s.age)
  const plan: Life = {
    ...old,
    age: s.age,
    retire: Math.max(old.retire, s.age),
    monthly: s.monthly - p.pension - (p.route === 'pension' ? p.isa : 0),
    raise: 0,
    growth: s.growth,
    events: kept,
  }
  const event = incomeEvent(r.pension.start, s.payout, r.pension.net)
  return { event, plan: event ? withPension(plan, event) : plan }
}
