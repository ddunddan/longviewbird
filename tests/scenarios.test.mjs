import assert from 'node:assert/strict'
import test from 'node:test'
import { initial, scenarioPlans, simulate, problem } from '../src/demo.ts'

const future = (change = {}) => ({ ...initial, future: true, ...change })
const ends = (p, spread) =>
  scenarioPlans(p, spread).map((s) => simulate(s.plan).rows.at(-1))

test('low and high shift only the price growth around the entered rate', () => {
  const p = future({ rate: 5, years: 40 })
  const list = scenarioPlans(p, 2)
  assert.deepEqual(
    list.map((s) => [s.name, s.plan.rate]),
    [
      ['비관', 3],
      ['보통', 5],
      ['낙관', 7],
    ],
  )
  assert.equal(list[1].plan, p)
  for (const s of list) assert.deepEqual({ ...s.plan, rate: 5 }, p)
})

test('values match the closed form for a deposit and monthly contributions', () => {
  const p = future({ rate: 5, years: 30 })
  const rows = ends(p, 2)
  for (const [i, rate] of [3, 5, 7].entries()) {
    // Example dividends of 1.6% and 0.7%, less 15%, are bought back in.
    const value = [
      [0.6, 0.016],
      [0.4, 0.007],
    ].reduce((sum, [weight, paid]) => {
      const g = (1 + rate / 100) ** (1 / 12) * (1 + (0.85 * paid) / 12)
      return sum + weight * (1e7 * g ** 360 + (5e5 * (g ** 360 - 1)) / (g - 1))
    }, 0)
    assert.ok(Math.abs(rows[i].value / value - 1) < 1e-9)
    assert.equal(rows[i].paid, 190000000)
  }
  assert.ok(rows[0].takeHome < rows[1].takeHome)
  assert.ok(rows[1].takeHome < rows[2].takeHome)
})

test('detailed plans shift every asset and keep dividends and exchange rates', () => {
  const detail = {
    basis: 'price',
    years: 12,
    startFx: 1250,
    endFx: 1500,
    rates: {
      VOO: { price: 4.5, dividend: 2 },
      QQQ: { price: -3, dividend: 1.25 },
    },
  }
  const p = future({ detail })
  const [low, middle, high] = scenarioPlans(p, 1)
  assert.equal(middle.plan, p)
  assert.deepEqual(low.plan.detail, {
    ...detail,
    rates: {
      VOO: { price: 3.5, dividend: 2 },
      QQQ: { price: -4, dividend: 1.25 },
    },
  })
  assert.equal(high.plan.detail.rates.QQQ.price, -2)
  assert.deepEqual(p.detail, detail)
})

test('rates stay valid at the input limits and after decimal shifts', () => {
  for (const rate of [-50, -49.5, 0.1, 4.0001, 49, 50])
    for (const spread of [1, 2, 3])
      for (const s of scenarioPlans(future({ rate }), spread))
        assert.equal(problem(s.plan), '')
  assert.equal(scenarioPlans(future({ rate: 50 }), 3)[2].plan.rate, 50)
  assert.equal(scenarioPlans(future({ rate: 0.1 }), 2)[2].plan.rate, 2.1)
})
