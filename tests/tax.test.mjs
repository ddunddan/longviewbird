import assert from 'node:assert/strict'
import test from 'node:test'
import { runLedger } from '../src/engine.ts'
import { initial, simulate } from '../src/demo.ts'
import * as market from '../src/market.ts'
import { readFileSync } from 'node:fs'

const checks = {
  residence: 'yes',
  broker: 'yes',
  income: 'yes',
  trades: 'yes',
  ordinary: 'yes',
}
const frames = [
  { date: '2025-01-31', deposit: '10000000', fx: '1000', prices: { A: '100' } },
  {
    date: '2025-02-28',
    deposit: '0',
    fx: '1000',
    prices: { A: '100' },
    dividends: [{ id: 'A', perShare: '10', payDate: '2025-02-28' }],
  },
  {
    date: '2025-03-31',
    deposit: '0',
    fx: '1000',
    prices: { A: '50' },
    splits: { A: '2' },
    dividends: [{ id: 'A', perShare: '5', payDate: '2025-04-30' }],
  },
  { date: '2025-04-30', deposit: '0', fx: '1000', prices: { A: '50' } },
]
test('a ledger without a selected tax model never quotes proceeds', () => {
  const end = runLedger({ frames, weights: { A: 100 } }).rows.at(-1)
  assert.equal(end.takeHome, null)
  assert.equal(end.capitalTax, null)
  assert.equal(end.value, 11772250)
})
test('gross path compounds its own shares, including splits and delayed payments', () => {
  const { rows } = runLedger({ frames, weights: { A: 100 }, tax: 'standard' })
  assert.equal(rows[2].grossValue, 11000000)
  assert.equal(rows[2].takeHome, null)
  assert.equal(rows[2].unpaid, true)
  assert.equal(rows[3].grossValue, 12100000)
  assert.equal(rows[3].cost, 11772250)
  assert.equal(rows[3].withheld, 312750)
  assert.equal(rows[3].takeHome, 11772250)
})
test('unconfirmed or ineligible scenarios retain valuations but no sale estimate', () => {
  const baseline = simulate(initial).rows.at(-1)
  for (const key of Object.keys(checks))
    for (const value of ['unknown', 'no', undefined, true]) {
      const r = simulate({
        ...initial,
        tax: 'checked',
        checks: { ...checks, [key]: value },
      })
      assert.equal(r.assessment.issue, key)
      const end = r.rows.at(-1)
      assert.equal(end.grossValue, baseline.grossValue)
      assert.equal(end.value, baseline.value)
      for (const k of [
        'deduction',
        'capitalTax',
        'takeHome',
        'netProfit',
        'totalTax',
      ])
        assert.equal(end[k], null)
    }
  assert.equal(
    simulate({ ...initial, tax: 'checked' }).rows.at(-1).takeHome,
    null,
  )
  assert.equal(
    simulate({ ...initial, tax: 'checked', checks }).rows.at(-1).takeHome,
    baseline.takeHome,
  )
})
const snapshot = JSON.parse(
  readFileSync(new URL('../public/h10-krw.json', import.meta.url)),
)
const plan = {
  initial: 10000000,
  monthly: 500000,
  start: '2016-01',
  end: '2025-12',
  fixed: false,
  weights: { LVA: 100 },
  tax: 'checked',
  checks,
}
test('only an internally generated daily model can use checked assumptions', () => {
  const run = (p) => market.backtestExample(snapshot.fx, snapshot.last, p)
  const result = run(plan)
  const end = result.rows.at(-1)
  assert.ok(end.takeHome > 0)
  assert.ok(end.grossValue > end.value)
  assert.equal(result.assessment.issue, null)
  assert.ok(Math.abs(end.capitalTax - (end.gain - 2500000) * 0.22) < 0.00001)
  assert.ok(Math.abs(end.takeHome - (end.value - end.capitalTax)) < 0.00001)
  for (const changed of [
    { tax: 'standard' },
    { tax: 'excluded' },
    { checks: { ...checks, income: 'unknown' } },
  ]) {
    const closed = run({ ...plan, ...changed })
    assert.equal(closed.rows.at(-1).value, end.value)
    assert.equal(closed.rows.at(-1).takeHome, null)
  }
})
test('v1 file provenance cannot be supplied by a file or tax answers', () => {
  const days = Object.keys(snapshot.fx).filter(
    (d) => d >= '2025-01-01' && d < '2025-04-01',
  )
  const prices = Object.fromEntries(days.map((d) => [d, '100']))
  const source = market.parseMarket({
    version: 1,
    source: '가상 주가 · 미국 연준 H.10 환율',
    asOf: '2025-04-01',
    example: true,
    tax: 'standard',
    eligible: true,
    fx: snapshot.fx,
    instruments: {
      LVA: {
        prices,
        adjusted: prices,
        splits: {},
        dividends: [],
        verified: true,
      },
    },
  })
  const r = market.backtest(source, {
    ...plan,
    start: '2025-01',
    end: '2025-03',
  })
  assert.equal(r.assessment.issue, 'unverified')
  assert.ok(
    r.rows.every((row) => row.capitalTax === null && row.takeHome === null),
  )
  assert.ok(r.rows.at(-1).grossValue > 0)
})

test('a payment beyond the selected end only blocks proceeds from ex-date onward', () => {
  const r = market.backtestExample(snapshot.fx, snapshot.last, {
    ...plan,
    start: '2022-05',
    end: '2022-07',
  })
  assert.equal(r.pending, 1)
  assert.equal(r.assessment.issue, 'pending')
  assert.ok(r.rows.find((r) => r.date === '2022-07-26').takeHome > 0)
  assert.equal(r.rows.find((r) => r.date === '2022-07-27').unpaid, true)
  assert.equal(r.rows.at(-1).takeHome, null)
  assert.ok(r.rows.at(-1).value > 0)
  const extended = market.backtestExample(snapshot.fx, snapshot.last, {
    ...plan,
    start: '2022-05',
    end: '2022-08',
  })
  assert.deepEqual(r.rows, extended.rows.slice(0, r.rows.length))
  assert.ok(extended.rows.at(-1).takeHome > 0)
})
