import assert from 'node:assert/strict'
import test from 'node:test'
import {
  begin,
  cash,
  defaultRate,
  itemIssue,
  rebalance,
  runPortfolio,
  studioIssue,
} from '../src/portfolio.ts'
import { initial, simulate } from '../src/demo.ts'

const item = (weights, changes = {}) => ({
  holdings: Object.entries(weights).map(([id, weight]) => ({ id, weight })),
  rebalance: false,
  ...changes,
})
const studio = (rates, changes = {}) => ({
  initial: 1000,
  monthly: 50,
  years: 10,
  items: [],
  rates: Object.fromEntries(
    Object.entries(rates).map(([id, [price, dividend, drop = 50]]) => [
      id,
      { price, dividend, drop },
    ]),
  ),
  ...changes,
})
const close = (a, b, t = 0.01) => assert.ok(Math.abs(a - b) <= t, `${a} ${b}`)

test('without rebalancing the result equals the detailed transaction ledger', () => {
  const cases = [
    [{ VOO: 60, QQQ: 40 }, { VOO: [5, 1.6], QQQ: [9, 0.7] }, {}],
    [{ VOO: 50, SCHD: 50 }, { VOO: [-3, 2], SCHD: [4, 3.5] }, { years: 20 }],
    [{ AAPL: 100 }, { AAPL: [7, 0] }, { initial: 0, monthly: 100, years: 40 }],
  ]
  for (const [weights, rates, changes] of cases) {
    const s = studio(rates, changes)
    const p = item(weights)
    const r = runPortfolio(s, p)
    const { rows, assessment } = simulate({
      ...initial,
      initial: s.initial,
      monthly: s.monthly,
      future: true,
      holdings: p.holdings,
      detail: {
        basis: 'price',
        years: s.years,
        startFx: 1400,
        endFx: 1400,
        rates: Object.fromEntries(
          Object.entries(rates).map(([id, [price, dividend]]) => [
            id,
            { price, dividend },
          ]),
        ),
      },
    })
    const last = rows.at(-1)
    close(r.value, last.value)
    close(r.paid, last.paid)
    close(r.dividendTax, last.withheld)
    close(r.income, last.netDiv)
    close(r.capitalTax, last.capitalTax)
    rows.forEach((row, i) => close(r.path[i], row.value))
    assert.equal(r.takeHome === null, last.takeHome === null)
    assert.equal(r.limitYear === null, assessment.limitYear === null)
    if (r.takeHome !== null) close(r.takeHome, last.takeHome)
  }
})
test('a flat portfolio returns the deposits and loses only the assumed drop', () => {
  const s = studio({ VOO: [0, 0, 40], [cash]: [0, 0, 0] })
  const r = runPortfolio(s, item({ VOO: 75, [cash]: 25 }))
  assert.equal(r.paid, 70_000_000)
  close(r.value, 70_000_000)
  close(r.takeHome, 70_000_000)
  close(r.lost, 0.75 * 0.4 * 70_000_000)
})
test('deposit interest is taxed at 15.4% and never as a gain on sale', () => {
  const s = studio({ [cash]: [0, 10, 0] }, { monthly: 0, years: 1 })
  const r = runPortfolio(s, item({ [cash]: 100 }))
  const step = 1.1 ** (1 / 12) - 1
  close(r.value, 10_000_000 * (1 + 0.846 * step) ** 12)
  assert.equal(r.capitalTax, 0)
  assert.ok(r.interestTax > 0)
  assert.equal(r.dividendTax, 0)
  close(r.value - r.paid, r.income)
})
test('rebalancing sells the gain, keeps its tax aside and restores the weights', () => {
  // 1억원 at half gain against 5천만원 without any: sell to half of what is left.
  const lots = [
    { weight: 0.5, value: 100_000_000, cost: 50_000_000 },
    { weight: 0.5, value: 50_000_000, cost: 50_000_000 },
  ]
  const tax = rebalance(lots)
  // T = .22 × ((25,000,000 + T/2) × .5 − 2,500,000), so T × .945 = 2,200,000.
  close(tax, 2_200_000 / 0.945)
  close(lots[0].value, (150_000_000 - tax) / 2)
  close(lots[1].value, lots[0].value)
  close(lots[0].cost, lots[0].value / 2)
  close(lots[1].cost, lots[1].value)
  // Inside the yearly exemption nothing is due.
  const small = [
    { weight: 0.5, value: 6_000_000, cost: 1_000_000 },
    { weight: 0.5, value: 4_000_000, cost: 4_000_000 },
  ]
  assert.equal(rebalance(small), 0)
  close(small[0].value, 5_000_000)
})
test('rebalancing keeps the weights and changes nothing when returns are equal', () => {
  const same = studio({ VOO: [5, 0], QQQ: [5, 0] })
  const drift = item({ VOO: 60, QQQ: 40 })
  close(
    runPortfolio(same, { ...drift, rebalance: true }).value,
    runPortfolio(same, drift).value,
  )
  const apart = studio({ VOO: [2, 0], QQQ: [15, 0] }, { years: 20 })
  const kept = runPortfolio(apart, { ...drift, rebalance: true })
  const left = runPortfolio(apart, drift)
  assert.ok(left.weights[1].share > 0.7)
  assert.ok(kept.weights[1].share < 0.45)
  assert.ok(kept.rebalanceTax > 0)
  assert.equal(left.rebalanceTax, 0)
})
test('yearly dividends and interest above 20 million won leave the tax open', () => {
  const rates = { SCHD: [0, 10], [cash]: [0, 10, 0] }
  const at = (weights, initial) =>
    runPortfolio(
      studio(rates, { initial, monthly: 0, years: 3 }),
      item(weights),
    )
  assert.equal(at({ SCHD: 100 }, 19000).limitYear, 2)
  assert.equal(at({ SCHD: 100 }, 19000).takeHome, null)
  assert.ok(at({ SCHD: 50, [cash]: 50 }, 30000).limitYear)
  assert.equal(at({ SCHD: 100 }, 10000).limitYear, null)
})
test('example assumptions give every stock the same total return', () => {
  for (const id of ['VOO', 'QQQ', 'SCHD', 'NVDA', 'XBI']) {
    const r = defaultRate(id)
    close(r.price + r.dividend, 7, 1e-9)
    assert.ok(r.drop >= 30 && r.drop <= 90)
  }
  assert.equal(defaultRate(cash).drop, 0)
})
test('the first portfolio is the plan already on screen', () => {
  const s = begin(initial)
  assert.deepEqual(s.items[0].holdings, initial.holdings)
  assert.deepEqual([s.initial, s.monthly, s.years], [1000, 50, 10])
  assert.equal(studioIssue(s), '')
  for (const p of s.items) assert.equal(itemIssue(p, s.rates), '')
  const only = begin({ ...initial, holdings: [{ id: 'VOO', weight: 100 }] })
  assert.equal(only.items[1].holdings.length, 2)
  const typed = begin({
    ...initial,
    future: true,
    detail: {
      basis: 'price',
      years: 25,
      startFx: 1400,
      endFx: 1400,
      rates: {
        VOO: { price: 3, dividend: 2 },
        QQQ: { price: 4, dividend: 1 },
      },
    },
  })
  assert.equal(typed.years, 25)
  assert.deepEqual(typed.rates.VOO, { price: 3, dividend: 2, drop: 40 })
})
test('wrong inputs are explained for the right portfolio', () => {
  const s = begin(initial)
  for (const c of [{ initial: -1 }, { years: 41 }, { initial: 0, monthly: 0 }])
    assert.ok(studioIssue({ ...s, ...c }))
  const bad = (weights) => itemIssue(item(weights), s.rates)
  assert.match(bad({ VOO: 90 }), /90%/)
  assert.match(bad({ VOO: 100, QQQ: 0 }), /QQQ/)
  assert.match(bad({}), /하나 이상/)
  assert.match(bad({ NOPE: 100 }), /서로 다른/)
  assert.match(
    itemIssue(item({ VOO: 100 }), {
      VOO: { price: NaN, dividend: 0, drop: 0 },
    }),
    /VOO 가정/,
  )
  assert.throws(() => runPortfolio(s, item({ VOO: 90 })))
})
