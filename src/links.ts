import { lastAge } from './fire.ts'
import { maxEvents, type Life, type LifeEvent } from './life.ts'
import type { Pension, PensionResult } from './pension.ts'
import type { Outcome, Studio } from './portfolio.ts'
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
/** The after-tax pension as one steady monthly income with the same total. */
export function pensionEvent(
  p: Pension,
  r: PensionResult,
): Omit<LifeEvent, 'id'> | null {
  const amount = Math.floor(r.net / (12 * p.payout) / 10_000)
  if (p.start >= lastAge || amount < 1) return null
  return {
    name: pensionName,
    age: p.start,
    kind: 'income',
    amount,
    years: p.payout,
  }
}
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
