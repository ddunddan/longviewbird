import assert from 'node:assert/strict'
import test from 'node:test'
import {
  dividendIssue,
  example,
  limitNet,
  monthlyFor,
  needed,
  overLimit,
  runDividend,
  ways,
} from '../src/dividend.ts'

const close = (a, b, t = 0.01) => assert.ok(Math.abs(a - b) <= t, `${a} ${b}`)

test('the money needed today pays exactly the goal after withholding', () => {
  const need = needed({ ...example, rate: 4 })
  close((need * 0.04 * 0.85) / 12, 1_000_000)
  close(
    (needed({ ...example, rate: 4, place: 'kr' }) * 0.04 * 0.846) / 12,
    1_000_000,
  )
})
test('equal growth of price and dividend keeps the yield', () => {
  const r = runDividend(example)
  close(r.yield, 3.5, 1e-9)
  close(r.need, r.needNow)
  assert.equal(r.months, 206)
  assert.ok(r.path[205] < 1_000_000 && r.path[206] >= 1_000_000)
  // Ten years of dividends that rise 3.5% a year.
  close(r.path.at(-1), r.path[206] * 1.035 ** 10, 1)
})
test('a dividend rising faster than the price needs less money later', () => {
  const r = runDividend({ ...example, growth: 6, price: 1 })
  assert.ok(r.yield > 3.5 && r.need < r.needNow)
  const s = runDividend({ ...example, growth: 1, price: 6 })
  assert.ok(s.yield < 3.5 && s.need > s.needNow)
})
test('20m won a year before tax is where certainty ends', () => {
  close(limitNet('us'), 1_416_666.67)
  close(limitNet('kr'), 1_410_000)
  assert.equal(overLimit({ ...example, goal: 141 }), false)
  assert.equal(overLimit({ ...example, goal: 142 }), true)
  assert.equal(overLimit({ ...example, goal: 141, place: 'kr' }), false)
  // The limit can also be crossed after the goal, while dividends keep rising.
  const r = runDividend({ ...example, goal: 141 })
  assert.ok(r.limitAt > r.months)
  assert.equal(runDividend(example).limitAt, null)
})
test('already enough, never enough and the smallest deposit', () => {
  assert.equal(runDividend({ ...example, value: 50_000 }).months, 0)
  assert.deepEqual(ways({ ...example, value: 50_000 }), [])
  const never = { ...example, monthly: 0, growth: 0, price: 0, rate: 0.1 }
  assert.equal(runDividend(never).months, null)
  const least = monthlyFor(example, 120)
  assert.ok(runDividend({ ...example, monthly: least }).months <= 120)
  assert.ok(runDividend({ ...example, monthly: least - 1 }).months > 120)
})
test('inputs that cannot be calculated are explained', () => {
  assert.equal(dividendIssue(example), '')
  for (const change of [
    { goal: 0 },
    { value: 0, monthly: 0 },
    { rate: 0 },
    { rate: 21 },
    { growth: NaN },
    { price: -21 },
    { raise: 21 },
  ])
    assert.ok(dividendIssue({ ...example, ...change }), JSON.stringify(change))
  assert.throws(() => runDividend({ ...example, goal: 1.5 }))
})
