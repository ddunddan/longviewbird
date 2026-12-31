import assert from 'node:assert/strict'
import test from 'node:test'
import { initial, simulate, problem, yearsOf } from '../src/demo.ts'

function scenario(price = 0, dividend = 0) {
  return {
    ...initial,
    future: true,
    rate: 49,
    fixed: true,
    monthly: 0,
    holdings: [{ id: 'VOO', weight: 100 }],
    detail: {
      basis: 'price',
      years: 1,
      startFx: 1000,
      endFx: 1000,
      rates: { VOO: { price, dividend } },
    },
  }
}

test('flat prices, dividends and FX give exactly zero profit for 30 years', () => {
  const p = scenario()
  p.detail.years = 30
  p.monthly = 50
  const { rows, ledger, investorAnnual } = simulate(p)
  assert.equal(rows.length, 361)
  assert.equal(ledger.length, 361)
  assert.equal(rows.at(-1).value, 190000000)
  assert.equal(rows.at(-1).profit, 0)
  assert.equal(investorAnnual, 0)
})

test('single deposit with a price loss or only FX movement', () => {
  const p = scenario(-50)
  const loss = simulate(p)
  assert.equal(loss.rows.at(-1).value, 5000000)
  assert.equal(loss.investorAnnual, -0.5)
  const fx = scenario()
  fx.detail.endFx = 1440
  const { rows, investorAnnual } = simulate(fx)
  assert.equal(rows[6].fx, 1200)
  assert.equal(rows[12].fx, 1440)
  assert.equal(rows[12].usdProfit, 0)
  assert.equal(rows[12].fxEffect, 4400000)
  assert.equal(rows[12].value, 14400000)
  assert.equal(rows[12].takeHome, 13982000)
  assert.equal(investorAnnual, 0.44)
})

test('dividend-only path reinvests once before each monthly contribution and raises basis', () => {
  const p = scenario(0, 12)
  p.monthly = 10
  const { rows, ledger } = simulate(p)
  assert.equal(rows[1].grossDiv, 100000)
  assert.equal(rows[1].withheld, 15000)
  assert.equal(rows[1].cost, 10185000)
  assert.deepEqual(
    ledger.slice(0, 3).map((t) => t.kind),
    ['buy', 'reinvest', 'buy'],
  )
  assert.equal(ledger.filter((t) => t.kind === 'reinvest').length, 12)
  const v = 1.0085 ** 12
  assert.ok(
    Math.abs(rows[12].value - (1e7 * v + (1e5 * (v - 1)) / 0.0085)) < 0.0001,
  )
  assert.equal(rows[12].value, rows[12].cost)
  assert.equal(rows[12].capitalTax, 0)
  p.initial = 0
  const noInitial = simulate(p)
  assert.equal(noInitial.rows[1].grossDiv, 0)
  assert.equal(noInitial.rows[2].grossDiv, 1000)
})

test('a repeating per-share dividend reaches the income limit without exceeding it', () => {
  // KRW 300m × 80% / 12 = 20m. A second payment really exceeds the limit.
  const p = scenario(0, 80)
  p.initial = 30000
  const { rows } = simulate(p)
  assert.equal(rows[1].annualGross, 20000000)
  assert.equal(rows[1].limitYear, null)
  assert.equal(rows[1].takeHome, 317000000)
  assert.equal(rows[2].limitYear, '2027')
  assert.equal(rows[2].takeHome, null)
})

test('offsetting price and FX growth preserve an exact dividend boundary', () => {
  // 0.8 × 1.25 = 1, so the initial KRW 1bn earns exactly 2% in January.
  const p = scenario(-20, 24)
  p.initial = 100000
  p.detail.endFx = 1250
  const { rows } = simulate(p)
  assert.equal(rows[1].limitYear, null)
  assert.equal(rows[1].takeHome, 1017000000)
  assert.equal(rows[2].annualGross, 40340000)
  assert.equal(rows[2].takeHome, null)
})

test('aggregate dividends distinguish one won below, at and above the limit', () => {
  // Only 4% of KRW 300m varies by 0.0001 percentage point per year.
  for (const [rate, gross, proceeds] of [
    [79.9999, 19999999, 316999999.15],
    [80, 20000000, 317000000],
    [80.0001, 20000001, null],
  ]) {
    const p = scenario(0, rate)
    p.initial = 30000
    p.holdings = [
      { id: 'VOO', weight: 4 },
      { id: 'QQQ', weight: 96 },
    ]
    p.detail.rates.QQQ = { price: 0, dividend: 80 }
    const january = simulate(p).rows[1]
    assert.equal(january.annualGross, gross)
    assert.equal(january.limitYear, proceeds === null ? '2027' : null)
    assert.equal(january.takeHome, proceeds)
  }
})

test('ticker-specific assumptions follow identifiers, not order or drifted weights', () => {
  const p = scenario(10)
  p.holdings = [
    { id: 'QQQ', weight: 40 },
    { id: 'VOO', weight: 60 },
  ]
  p.detail.rates.QQQ = { price: -20, dividend: 0 }
  const last = simulate(p).rows.at(-1)
  assert.equal(last.positions.VOO.value, 6600000)
  assert.equal(last.positions.QQQ.value, 3200000)
  assert.equal(last.value, 9800000)
  assert.equal(last.grossDiv, 0)
})

test('simple forecasts and past simulations ignore inactive detailed assumptions', () => {
  const p = scenario(1, 3)
  p.detail.years = 27
  p.future = false
  const { detail, ...rest } = p
  assert.equal(yearsOf(p), 10)
  assert.deepEqual(simulate(p), simulate(rest))
  const last = simulate({ ...rest, future: true, years: 1 }).rows.at(-1)
  assert.ok(last.grossDiv > 0)
  // 49% growth and 1.6% dividends a year, less 15% US tax, paid monthly.
  const expected = 14900000 * (1 + (0.016 * 0.85) / 12) ** 12
  assert.ok(Math.abs(last.value - expected) < 0.01)
  assert.equal(last.fx, 1400)
})

test('reject missing, total-return, stale and malformed assumptions before calculating', () => {
  for (const change of [
    { basis: 'total' },
    { years: 0 },
    { years: 41 },
    { years: 1.5 },
    { startFx: 0 },
    { endFx: NaN },
    { rates: {} },
    { rates: null },
    { rates: { VOO: null } },
    { rates: { VOO: { price: 5, dividend: 1, totalReturn: 7 } } },
    {
      rates: { VOO: { price: 5, dividend: 1 }, QQQ: { price: 3, dividend: 2 } },
    },
  ]) {
    const p = scenario()
    Object.assign(p.detail, change)
    assert.ok(problem(p))
    assert.throws(() => simulate(p))
  }
  for (const p of [
    scenario(51),
    scenario(-51),
    scenario(NaN),
    scenario(0, -1),
    scenario(0, 101),
    scenario(0, Infinity),
  ])
    assert.ok(problem(p))
})

test('detailed assumptions match simple mode with a common price return, example dividends and fixed FX', () => {
  const simple = { ...initial, future: true, rate: 7, years: 5 }
  const detail = {
    basis: 'price',
    years: 5,
    startFx: 1400,
    endFx: 1400,
    rates: {
      VOO: { price: 7, dividend: 1.6 },
      QQQ: { price: 7, dividend: 0.7 },
    },
  }
  const a = simulate(simple)
  const b = simulate({ ...simple, detail })
  assert.deepEqual(b.rows, a.rows)
  assert.equal(b.investorAnnual, a.investorAnnual)
})

test('detailed dividends can exclude total after-tax proceeds without removing pre-sale valuations', () => {
  const p = scenario(0, 12)
  p.initial = 100000
  const last = simulate(p).rows.at(-1)
  assert.equal(last.limitYear, '2027')
  assert.equal(last.takeHome, null)
  assert.ok(last.value > last.paid)
  const optedOut = scenario(50, 2)
  optedOut.tax = 'excluded'
  const end = simulate(optedOut).rows.at(-1)
  assert.ok(end.netDiv > 0)
  assert.equal(end.takeHome, null)
  assert.equal(end.capitalTax, null)
})
