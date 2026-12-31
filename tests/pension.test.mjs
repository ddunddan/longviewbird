import assert from 'node:assert/strict'
import test from 'node:test'
import {
  example,
  lateStarts,
  lowTaxPayout,
  pensionCases,
  pensionIssue,
  runPension,
} from '../src/pension.ts'
import { initial, simulate } from '../src/demo.ts'
import { plain } from './plain.ts'

const run = (changes) => runPension({ ...example, ...changes })
const issue = (changes) => pensionIssue({ ...example, ...changes })
// No growth, so every amount can be checked by hand.
const flat = { growth: 0, payoutGrowth: 0 }

test('a flat plan returns credits first and pays the balance out evenly', () => {
  // 30만원 × 12 × 10년 = 3,600만원, paid over 10 years from 60.
  const r = run({
    ...flat,
    age: 45,
    years: 10,
    start: 60,
    payout: 10,
    monthly: 30,
  })
  assert.equal(r.paid, 36_000_000)
  assert.equal(r.refunds, 10 * 540_000)
  assert.equal(r.atStart, 36_000_000)
  assert.deepEqual(
    r.received.map((y) => [y.gross, y.tax, y.net]),
    Array(10).fill([3_600_000, 198_000, 3_402_000]),
  )
  assert.equal(r.rows.at(-1).closing, 0)
  assert.equal(r.capped, 0)
})
test('saving matches the monthly future simulator for the same deposits', () => {
  const plan = {
    ...initial,
    future: true,
    rate: 5,
    initial: 1000,
    monthly: 50,
    years: 40,
  }
  const r = run({ initial: 1000, monthly: 50, years: 40, start: 70 })
  assert.ok(Math.abs(r.atStart - simulate(plain(plan)).rows.at(-1).value) < 1)
})
test('money without a tax credit leaves first and is never taxed', () => {
  // 100만원 a month: 600만원 credited and 600만원 not, for 10 years.
  const r = run({
    ...flat,
    age: 50,
    years: 10,
    start: 60,
    payout: 10,
    monthly: 100,
  })
  assert.equal(r.atStart, 120_000_000)
  assert.equal(r.refunds, 10 * 900_000)
  assert.deepEqual(
    r.received.map((y) => y.taxable),
    [...Array(5).fill(0), ...Array(5).fill(12_000_000)],
  )
  assert.equal(r.tax, 5 * 660_000)
  const none = run({
    ...flat,
    age: 50,
    years: 10,
    start: 60,
    payout: 10,
    credit: 'none',
  })
  assert.equal(none.refunds, 0)
  assert.equal(none.tax, 0)
})
test('rates fall at 70 and 80, and crossing 15 million won taxes the whole year', () => {
  const old = run({ ...flat, monthly: 10, start: 65, payout: 20 })
  const rate = (age) => old.received.find((y) => y.age === age).rate
  assert.deepEqual([65, 69, 70, 79, 80, 84].map(rate), [55, 55, 44, 44, 33, 33])
  // 50만원 × 12 × 25년 = 1.5억원 over 10 years is exactly 1,500만원 a year.
  const edge = { ...flat, years: 25, start: 65, payout: 10 }
  assert.equal(run(edge).received[0].taxable, 15_000_000)
  assert.equal(run(edge).received[0].tax, 825_000)
  assert.equal(run(edge).over, 0)
  const above = run({ ...edge, years: 26 }).received[0]
  assert.equal(above.taxable, 15_600_000)
  assert.equal(above.tax, 2_574_000)
  assert.equal(lowTaxPayout({ ...example, ...edge, years: 26 }), 11)
  assert.equal(lowTaxPayout({ ...example, ...edge }), null)
  assert.equal(lowTaxPayout(example), null)
})
test('the yearly receiving limit pushes money to later years', () => {
  const r = run({ age: 45, years: 10, start: 55, payout: 10, payoutGrowth: 10 })
  const [first] = r.received
  assert.ok(first.capped)
  // First eligible year: balance ÷ 10 × 120%.
  assert.equal(first.gross, Math.round(r.atStart * 0.12))
  assert.ok(r.received.at(-1).gross > first.gross)
  assert.ok(Math.abs(r.rows.at(-1).closing) < 0.01)
  // Eligible since 55, so the sixth year at 60 allows balance ÷ 5 × 120%.
  assert.equal(run({ payout: 5, ...flat }).capped, 0)
  assert.match(issue({ payout: 4 }).text, /5년 이상/)
  assert.deepEqual(issue({ payout: 4 }).fix.change, { payout: 5 })
  assert.equal(issue({ start: 65, payout: 1 }), null)
})
test('refunds go back the next March without passing the deposit limit', () => {
  const r = run({ ...flat, reinvest: true })
  assert.equal(r.rows[0].reinvested, 0)
  assert.equal(r.rows[1].reinvested, 900_000)
  assert.equal(r.reinvested, 29 * 900_000)
  assert.equal(r.atStart, r.paid + r.reinvested)
  // The returned refund is above the credited 600만원, so it comes out untaxed.
  assert.equal(
    r.received.reduce((n, y) => n + y.gross - y.taxable, 0),
    29 * 900_000,
  )
  // Below the credited limit, a refund earns another refund.
  const small = run({ ...flat, reinvest: true, monthly: 10 })
  assert.equal(small.rows[1].refund, Math.round((1_200_000 + 180_000) * 0.15))
  assert.equal(run({ reinvest: true, monthly: 150 }).reinvested, 0)
})
test('a loss consumes credited money before untaxed principal', () => {
  const r = run({ growth: -20, payoutGrowth: 0, monthly: 100 })
  const untaxed = 30 * 6_000_000
  assert.ok(r.atStart < untaxed)
  assert.equal(r.tax, 0)
})
test('impossible plans explain the rule and offer a valid change', () => {
  assert.equal(pensionIssue(example), null)
  const cases = [
    { start: 54, age: 20 },
    { start: 59 },
    { age: 53, years: 1, start: 55 },
    { initial: 1300 },
    { payout: 3 },
  ]
  for (const c of cases) {
    const found = issue(c)
    assert.ok(found.fix, found.text)
    assert.equal(issue({ ...c, ...found.fix.change }), null)
  }
  for (const c of [
    { age: 30.5 },
    { monthly: NaN },
    { monthly: 151 },
    { monthly: 0 },
    { years: 41 },
    { growth: 21 },
    { payoutGrowth: NaN },
    { payout: 41 },
  ])
    assert.ok(issue(c), JSON.stringify(c))
  assert.throws(() => run({ start: 40 }))
})
test('low and high cases move both growth rates and keep the plan', () => {
  const [low, mid, high] = pensionCases(example)
  assert.deepEqual([low.plan.growth, low.plan.payoutGrowth], [3, 1])
  assert.deepEqual([high.plan.growth, high.plan.payoutGrowth], [7, 5])
  assert.deepEqual(mid.plan, example)
  assert.equal(low.plan.monthly, example.monthly)
  assert.ok(low.result.net < mid.result.net && mid.result.net < high.result.net)
})
test('a later start keeps the ending ages and shows what catching up takes', () => {
  const late = (changes) => lateStarts({ ...example, ...changes })
  // No growth: 1.8억원 saved, so 25 years need 60만원 and 20 years 75만원.
  const [five, ten] = late(flat)
  assert.deepEqual([five.delay, ten.delay], [5, 10])
  assert.deepEqual([ten.plan.age, ten.plan.years], [40, 20])
  assert.deepEqual([ten.plan.start, ten.plan.payout], [60, 20])
  assert.deepEqual([five.result.paid, ten.result.paid], [15e7, 12e7])
  assert.deepEqual([five.catchUp, ten.catchUp], [60, 75])
  // With growth the first ten years bring more than their deposits.
  const now = runPension(example)
  const [, slow] = late({})
  assert.ok(
    now.atStart - slow.result.atStart > 2 * (now.paid - slow.result.paid),
  )
  const reach = (monthly) => runPension({ ...slow.plan, monthly }).atStart
  assert.ok(reach(slow.catchUp) >= now.atStart)
  assert.ok(reach(slow.catchUp - 1) < now.atStart)
  // The yearly deposit limit can make catching up impossible.
  assert.equal(late({ monthly: 150 })[1].catchUp, null)
})
test('later starts that break a pension rule are left out', () => {
  const delays = (changes) =>
    lateStarts({ ...example, ...changes }).map((l) => l.delay)
  assert.deepEqual(delays({ years: 10 }), [3, 5])
  assert.deepEqual(delays({ years: 1 }), [])
  // Joining at 54 or later moves the first payout year past 58.
  assert.deepEqual(delays({ age: 50, years: 8, start: 58 }), [1, 3])
  assert.deepEqual(delays({ age: 53, years: 5, start: 58, payout: 10 }), [])
})
