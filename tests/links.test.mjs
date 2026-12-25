import assert from 'node:assert/strict'
import test from 'node:test'
import { initial } from '../src/demo.ts'
import {
  example,
  incomeAt,
  lifeIssue,
  maxEvents,
  runLife,
} from '../src/life.ts'
import { matchingRate, pensionEvent, withPension } from '../src/links.ts'
import { example as pension, runPension } from '../src/pension.ts'
import { begin, runPortfolio } from '../src/portfolio.ts'
import { readPlan } from '../src/keep.ts'

const studio = begin(initial)
const near = (a, b, part) => assert.ok(Math.abs(a / b - 1) < part, `${a} ${b}`)

test('one stock without dividends gives back its own price return', () => {
  const s = { ...studio, rates: { VOO: { price: 6.5, dividend: 0, drop: 0 } } }
  const p = { holdings: [{ id: 'VOO', weight: 100 }], rebalance: false }
  assert.equal(matchingRate(s, runPortfolio(s, p).value), 6.5)
})
test('the matching rate reaches the same assets in the life timeline', () => {
  for (const p of studio.items)
    for (const rebalance of [false, true]) {
      const r = runPortfolio(studio, { ...p, rebalance })
      const life = runLife({
        ...example,
        initial: studio.initial,
        monthly: studio.monthly,
        raise: 0,
        growth: matchingRate(studio, r.value),
        retire: example.age + studio.years,
        events: [],
      })
      // Two decimals of a rate over ten years stay within 0.05%.
      near(life.atRetire, r.value, 0.0005)
    }
})
test('rates outside the retirement range are refused', () => {
  const s = { ...studio, rates: { VOO: { price: 30, dividend: 0, drop: 0 } } }
  const p = { holdings: [{ id: 'VOO', weight: 100 }], rebalance: false }
  assert.equal(matchingRate(s, runPortfolio(s, p).value), null)
  s.rates.VOO.price = -40
  assert.equal(matchingRate(s, runPortfolio(s, p).value), null)
})
test('the pension becomes a monthly income with the same total', () => {
  for (const p of [
    pension,
    { ...pension, initial: 1000, years: 10, start: 55, payout: 10 },
  ]) {
    const r = runPension(p)
    const e = pensionEvent(p, r)
    const total = 10_000 * e.amount * 12 * e.years
    assert.ok(total <= r.net && r.net - total < 10_000 * 12 * e.years)
    assert.deepEqual([e.age, e.years], [p.start, p.payout])
  }
  const late = { ...pension, age: 70, years: 30, start: 100, payout: 1 }
  assert.equal(pensionEvent(late, runPension(late)), null)
})
test('a pension is added once and updated the second time', () => {
  const event = pensionEvent(pension, runPension(pension))
  const once = withPension(example, event)
  assert.equal(once.events.length, example.events.length + 1)
  assert.equal(new Set(once.events.map((e) => e.id)).size, once.events.length)
  const twice = withPension(once, { ...event, amount: 7 })
  assert.equal(twice.events.length, once.events.length)
  assert.equal(twice.events.at(-1).amount, 7)
  const full = {
    ...example,
    events: Array.from({ length: maxEvents }, (_, i) => ({
      ...example.events[0],
      id: i + 1,
    })),
  }
  assert.equal(withPension(full, event), null)
})
test('a monthly income lowers withdrawals only for its years after retiring', () => {
  const flat = {
    ...example,
    initial: 0,
    monthly: 100,
    raise: 0,
    growth: 0,
    after: 0,
    spend: 100,
    income: 0,
    events: [],
  }
  const income = (age, years, amount = 60) => ({
    ...flat,
    events: [{ id: 1, name: '월세', kind: 'income', age, amount, years }],
  })
  // 360 months of money; ten years at 40 instead of 100 leaves 180 months more.
  const base = runLife(flat).emptyAt
  assert.equal(base, 720)
  assert.equal(runLife(income(60, 10)).emptyAt, base + 72)
  assert.equal(runLife(income(50, 15)).emptyAt, base + 36)
  assert.equal(runLife(income(40, 20)).emptyAt, base)
  // More than the spending is not invested again.
  assert.equal(runLife(income(60, 5, 500)).emptyAt, base + 60)
  const p = { ...income(60, 10), income: 30, incomeAge: 65 }
  assert.deepEqual(
    [359, 360, 420, 480].map((m) => incomeAt(p, m)),
    [0, 60, 90, 30],
  )
  assert.match(lifeIssue(income(60, 0)), /받는 기간/)
  assert.match(lifeIssue(income(60, undefined)), /받는 기간/)
  assert.deepEqual(readPlan('life', income(60, 10)), income(60, 10))
})
