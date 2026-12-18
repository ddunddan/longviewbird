import test from 'node:test'
import assert from 'node:assert/strict'
import { simulate, initial } from '../src/demo.ts'
import { backtest, parseMarket } from '../src/market.ts'
import { compareAssets } from '../src/comparison.ts'

// Give each synthetic month a weekday calendar. Weekend labels move to the
// last weekday together with the deposit, entitlement and payment.
function expand({ frames, weights }) {
  const sessions = []
  const fx = {}
  const instruments = Object.fromEntries(
    Object.keys(weights).map((id) => [
      id,
      { prices: {}, adjusted: {}, splits: {}, dividends: [] },
    ]),
  )
  const ends = new Map()
  for (const f of frames) {
    const ym = f.date.slice(0, 7)
    for (
      let t = Date.parse(ym + '-01');
      t <= Date.parse(f.date);
      t += 86400000
    ) {
      const day = new Date(t)
      if ([0, 6].includes(day.getUTCDay())) continue
      const date = day.toISOString().slice(0, 10)
      sessions.push(date)
      fx[date] = f.fx
      for (const [id, asset] of Object.entries(instruments)) {
        asset.prices[date] = f.prices[id]
        asset.adjusted[date] = '1'
      }
    }
    const date = sessions.at(-1)
    ends.set(f.date, date)
    for (const { id, perShare } of f.dividends)
      instruments[id].dividends.push({ date, payDate: date, perShare })
  }
  const market = parseMarket({
    version: 1,
    asOf: frames.at(-1).date,
    source: 'Synthetic parity',
    sessions,
    instruments,
    fx,
  })
  return { market, ends }
}

for (const overrides of [
  {},
  { years: 1, initial: 0 },
  { years: 3, fixed: true, monthly: 0 },
]) {
  test(
    'daily closes reproduce the monthly demo ledger ' +
      JSON.stringify(overrides),
    () => {
      const plan = { ...initial, ...overrides, tax: 'excluded' }
      const monthly = simulate(plan)
      const { market, ends } = expand(monthly.input)
      const daily = backtest(market, {
        weights: monthly.input.weights,
        initial: plan.initial * 10000,
        monthly: plan.monthly * 10000,
        start: monthly.rows[0].date.slice(0, 7),
        end: market.asOf.slice(0, 7),
        fixed: plan.fixed,
      })
      const byDate = new Map(daily.rows.map((r) => [r.date, r]))
      // Month numbers, display labels and peak indices refer to different grids.
      const balance = ({ date, month, peak, label, drop, ...fields }) => fields
      for (const row of monthly.rows) {
        const date = ends.get(row.date)
        assert.deepEqual(balance(byDate.get(date)), balance(row), date)
      }
      assert.deepEqual(
        daily.ledger,
        monthly.ledger.map((entry) => ({
          ...entry,
          date: ends.get(entry.date),
          ...(entry.exDate && { exDate: ends.get(entry.exDate) }),
        })),
      )
      // Monthly IRR compounds in equal months. XIRR compounds over actual days.
      const terminal = monthly.rows.at(-1).value
      for (const [result, years] of [
        [monthly, (_, i) => plan.years - i / 12],
        [
          daily,
          (date) =>
            (Date.parse(daily.last) - Date.parse(ends.get(date))) /
            86400000 /
            365,
        ],
      ]) {
        const implied = monthly.input.frames.reduce(
          (sum, f, i) =>
            sum +
            Number(f.deposit) * (1 + result.investorAnnual) ** years(f.date, i),
          0,
        )
        assert.ok(Math.abs(implied - terminal) < 0.01)
      }
    },
  )
}

test('flat split-adjusted USD prices can coexist with different investor and time-weighted returns', () => {
  const { market, ends } = expand(simulate({ ...initial, years: 1 }).input)
  const first = [...ends.values()][0]
  market.sessions = market.sessions.filter((d) => d >= first)
  for (const asset of Object.values(market.instruments)) {
    asset.prices = Object.fromEntries(
      market.sessions.map((d) => [d, d < '2025-06-30' ? '100' : '50']),
    )
    asset.adjusted = Object.fromEntries(market.sessions.map((d) => [d, '1']))
    asset.splits = { '2025-06-30': '2' }
    asset.dividends = [
      { date: '2025-06-30', payDate: '2025-06-30', perShare: '5' },
    ]
  }
  market.fx = Object.fromEntries(
    market.sessions.map((d) => [d, d === first ? '1000' : '1200']),
  )
  const daily = backtest(parseMarket(market), {
    weights: { VOO: 100 },
    initial: 1000000,
    monthly: 120000,
    start: '2024-12',
    end: '2025-12',
    fixed: false,
  })
  const row = daily.rows.at(-1)
  const comparison = compareAssets(
    market,
    ['VOO', 'QQQ'],
    'common',
    daily.last,
    1,
  )
  assert.equal(comparison.rows[0].first, daily.first)
  assert.equal(comparison.rows[0].cagr, 0)
  // Before June's deposit: (10 + 5) × 2 eligible shares, $127.50 net.
  assert.equal(row.usdProfit, 127.5)
  assert.equal(row.cost, 2440000 + 153000)
  assert.equal(row.profit, 353000)
  assert.equal(row.fxEffect, 353000 - 1600000 * 0.085)
  assert.equal(row.unit, 1.302) // 1.20 × 1.085
  assert.ok(daily.investorAnnual > 0 && daily.investorAnnual < row.unit - 1)
})
