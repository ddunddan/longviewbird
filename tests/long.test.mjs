import assert from 'node:assert/strict'
import test from 'node:test'
import { assets, initial, simulate, problem, fillOf } from '../src/demo.ts'
import { compareAccounts } from '../src/accounts.ts'

const near = (a, b, tolerance = 1e-12) =>
  assert.ok(Math.abs(a / b - 1) < tolerance, `${a} is not close to ${b}`)
const past = (years, change = {}) => ({ ...initial, years, ...change })

test('every whole year from 1 to 40 is accepted, nothing outside', () => {
  for (const future of [false, true]) {
    for (const years of [1, 2, 10, 11, 35, 40])
      assert.equal(problem(past(years, { future })), '')
    for (const years of [0, -1, 41, 1.5, NaN, null, '10'])
      assert.match(problem(past(years, { future })), /1~40년/)
  }
})

test('the ten recorded years are kept as they are and never marked as generated', () => {
  const ten = simulate(past(10))
  assert.equal(ten.filled, null)
  assert.equal(fillOf(past(10, { future: true })), null)
  assert.equal(fillOf(past(40, { future: true })), null)
  const forty = simulate(past(40))
  assert.equal(forty.rows.length, 481)
  assert.equal(forty.input.frames[0].date, '1985-12-31')
  const market = ({ date, fx, prices, dividends }) => ({
    date,
    fx,
    prices,
    dividends,
  })
  assert.deepEqual(
    forty.input.frames.slice(361).map(market),
    ten.input.frames.slice(1).map(market),
  )
  assert.deepEqual(forty.input.frames[360].prices, ten.input.frames[0].prices)
})

test('earlier months compound at the long-run average', () => {
  const { input, filled, rows } = simulate(past(40))
  const { frames } = input
  assert.equal(filled.months, 360)
  assert.equal(filled.from, '1985-12-31')
  assert.equal(filled.until, '2015-12-31')
  assert.equal(filled.rate, 7)
  const annual = 1.07
  for (const id of ['VOO', 'QQQ']) {
    const price = (i) => Number(frames[i].prices[id])
    for (const i of [0, 12, 180, 348]) near(price(i + 12) / price(i), annual)
    near(price(360) / price(0), annual ** 30)
  }
  // Exchange rates have no growth trend to extend, so the first one is held.
  assert.ok(frames.slice(0, 361).every((f) => f.fx === frames[360].fx))
  // A constant positive rate cannot produce a drawdown.
  assert.ok(rows.slice(0, 361).every((r) => r.drop === 0))
  const fixed = simulate(past(40, { fixed: true }))
  assert.ok(fixed.input.frames.every((f) => f.fx === '1400'))
})

test('every asset averages 7% over 1, 3, 5 and 10 years and differs only in swings', () => {
  const worst = {}
  for (const id of Object.keys(assets)) {
    const { input, rows } = simulate(
      past(10, { fixed: true, holdings: [{ id, weight: 100 }] }),
    )
    const price = input.frames.map((f) => Number(f.prices[id]))
    for (const years of [1, 3, 5, 10])
      near(price[120] / price[120 - 12 * years], 1.07 ** years)
    worst[id] = Math.min(...rows.map((r) => r.drop))
  }
  assert.ok(worst.NVDA < worst.VOO && worst.VOO < worst.SCHD)
})

test('an 11 year plan generates only the one missing year', () => {
  const { filled, rows } = simulate(past(11))
  assert.equal(filled.months, 12)
  assert.equal(filled.from, '2014-12-31')
  assert.equal(rows.length, 133)
})

test('account comparison covers 40 years and a realistic cumulative return', () => {
  const p = {
    product: 'kr',
    eligible: true,
    deposit: 10000000,
    years: 40,
    weight: 70,
    // 7% a year for 40 years is about +1,397%.
    gain: 97790000,
    taxGain: 10000000,
    isa: 'basic',
    salary: 55000000,
    transfer: 0,
    days: 0,
  }
  assert.equal(compareAccounts(p).pension.balance, 107790000)
  assert.match(compareAccounts({ ...p, years: 41 }).error, /1~40년/)
})
