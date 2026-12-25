import assert from 'node:assert/strict'
import test from 'node:test'
import {
  example,
  fireCases,
  fireIssue,
  levers,
  lastingRate,
  monthlyFor,
  runFire,
  sale,
} from '../src/fire.ts'

const run = (changes) => runFire({ ...example, ...changes })
// No growth and no raise, so every amount can be checked by hand.
const flat = {
  initial: 0,
  monthly: 100,
  raise: 0,
  growth: 0,
  after: 0,
  spend: 100,
  income: 0,
  rate: 4,
}

test('a flat plan reaches 25 years of spending in 25 years and spends it in 25', () => {
  const r = run(flat)
  // 100만원 × 12 ÷ 4% = 3억원, saved at 100만원 a month.
  assert.equal(r.target, 300_000_000)
  assert.equal(r.months, 300)
  assert.equal(r.paid, 300_000_000)
  assert.equal(r.value, 300_000_000)
  assert.equal(r.parts.tax, 0)
  assert.equal(r.emptyAt, 600)
  assert.equal(r.path.length, 601)
})
test('deposits rise once a year from the first amount', () => {
  const r = run({ ...flat, raise: 10 })
  assert.equal(r.path[12], 12_000_000)
  assert.equal(r.path[13], 13_100_000)
  assert.equal(r.path[24], 25_200_000)
  assert.equal(r.path[36], 39_720_000)
})
test('other income lowers the target, plus the gap until it starts', () => {
  const income = { ...flat, income: 40, incomeAge: 65, monthly: 0 }
  // Already paid: 60만원 × 12 ÷ 4%.
  const paid = run({ ...income, age: 65, initial: 18000 })
  assert.deepEqual([paid.months, paid.target], [0, 180_000_000])
  // Five years early needs 40만원 × 60 more, one month less each month.
  const early = { ...income, age: 60 }
  assert.equal(run({ ...early, initial: 20400 }).target, 204_000_000)
  assert.equal(run({ ...early, initial: 20400 }).months, 0)
  assert.equal(run({ ...early, initial: 20399 }).months, 1)
  assert.equal(run({ ...early, initial: 20400 }).parts.bridge, 24_000_000)
  // A long gap never asks for more than the plan without the income.
  const long = run({ ...income, age: 30, initial: 30000 })
  assert.equal(long.target, 300_000_000)
  assert.equal(long.parts.ignored, true)
  // Income above the spending leaves nothing to withdraw.
  const rich = run({ ...income, age: 70, income: 200, initial: 1 })
  assert.deepEqual([rich.months, rich.target, rich.emptyAt], [0, 0, null])
})
test('a sale covers its own capital gains tax above the yearly exemption', () => {
  assert.equal(sale(30_000_000, 0), 30_000_000)
  // Gain of exactly 250만원 is not taxed.
  assert.equal(sale(25_000_000, 0.1), 25_000_000)
  const gross = sale(30_000_000, 0.5)
  const tax = 0.22 * (gross * 0.5 - 2_500_000)
  assert.ok(tax > 0 && Math.abs(gross - tax - 30_000_000) < 1e-6)
  const r = run({})
  assert.ok(r.parts.tax > 0)
  assert.ok(r.target > (example.spend * 120000) / (example.rate / 100) - 1e9)
})
test('spending pays the capital gains tax once a year from the balance', () => {
  // Without growth after the date, every sale holds the same share of gain.
  const r = run({ ...flat, growth: 8, spend: 300 })
  const share = 1 - r.paid / r.value
  const tax = 0.22 * (36_000_000 * share - 2_500_000)
  assert.ok(tax > 0)
  const year = (n) => r.path[r.months + n]
  assert.ok(Math.abs(year(11) - (r.value - 33_000_000)) < 0.01)
  assert.ok(Math.abs(year(12) - (r.value - 36_000_000 - tax)) < 0.01)
  // The first year takes what the target was built from.
  assert.ok(
    Math.abs(r.parts.yearly - 36_000_000 - tax / (1 - 0.22 * share)) < 1,
  )
})
test('a plan that never gets there says so instead of guessing', () => {
  const r = run({ ...flat, monthly: 0, initial: 100 })
  assert.equal(r.months, null)
  assert.equal(r.emptyAt, null)
  assert.equal(r.path.length, 12 * (100 - example.age) + 1)
})
test('the needed deposit is the smallest whole amount that arrives in time', () => {
  const now = run({})
  const goal = now.months - 60
  const need = monthlyFor(example, goal)
  assert.ok(need > example.monthly)
  assert.ok(run({ monthly: need }).months <= goal)
  assert.ok(run({ monthly: need - 1 }).months > goal)
  assert.equal(monthlyFor({ ...example, ...flat }, 150), 200)
  assert.equal(monthlyFor(example, 0), null)
})
test('levers keep every other condition and never arrive later', () => {
  const now = run({})
  const list = levers(example)
  assert.ok(list.length >= 3)
  for (const l of list) {
    const changed = Object.keys(l.change)
    assert.equal(changed.length, 1)
    assert.ok(run(l.change).months === l.months && l.months <= now.months)
  }
})
test('low and high cases move both growth rates by the same step', () => {
  const [low, mid, high] = fireCases(example)
  assert.equal(low.plan.growth, example.growth - 2)
  assert.equal(high.plan.after, example.after + 2)
  assert.deepEqual(mid.plan, example)
  assert.ok(low.result.months > mid.result.months)
  assert.ok(mid.result.months > high.result.months)
})
test('a lasting rate is the highest tenth that keeps money until 100', () => {
  const p = { ...example, ...flat }
  // 3억원 lasts 25 years at 4%. From 30, 100만원 lasts longer when more is saved.
  const rate = lastingRate(p)
  assert.ok(rate < 4)
  assert.equal(runFire({ ...p, rate }).emptyAt, null)
  const next = Number((rate + 0.1).toFixed(1))
  assert.notEqual(runFire({ ...p, rate: next }).emptyAt, null)
  assert.equal(lastingRate({ ...p, after: 10 }), null)
})
test('inputs outside the supported range are explained', () => {
  assert.equal(fireIssue(example), '')
  for (const c of [
    { age: 30.5 },
    { age: 81 },
    { initial: 0, monthly: 0 },
    { initial: -1 },
    { monthly: NaN },
    { monthly: 10001 },
    { raise: -1 },
    { growth: 21 },
    { after: NaN },
    { spend: 0 },
    { income: -1 },
    { incomeAge: 101 },
    { rate: 0 },
    { rate: 11 },
  ])
    assert.ok(fireIssue({ ...example, ...c }), JSON.stringify(c))
  assert.throws(() => run({ rate: 0 }))
})
