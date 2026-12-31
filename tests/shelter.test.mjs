import assert from 'node:assert/strict'
import test from 'node:test'
import {
  cutAt,
  fittingMonthly,
  initial,
  isKorean,
  koreanPlan,
  problem,
  simulate,
} from '../src/demo.ts'
import { runLedger } from '../src/engine.ts'
import { readConditions } from '../src/keep.ts'
import { rowAfter, periodsOf } from '../src/period.ts'
import { begin, isKnown } from '../src/portfolio.ts'
import { isOverIncome, saleNote } from '../src/sale.ts'
import { contents, readShare, shareHash } from '../src/share.ts'
import { plain } from './plain.ts'

/** One Korean fund in a general account, whatever the site opens with. */
const tiger = {
  ...initial,
  holdings: [{ id: 'A133690', weight: 100 }],
}

const near = (a, b, e = 1e-4) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`)
const end = (p) => simulate(plain(p)).rows.at(-1)
const lump = {
  ...tiger,
  future: true,
  initial: 1000,
  monthly: 0,
  years: 1,
  rate: 50,
}

test('a gain on a Korean fund is taxed at 15.4% without the yearly exemption', () => {
  const r = end(lump)
  near(r.value, 15_000_000)
  near(r.fundTax, 770_000)
  near(r.takeHome, 14_230_000)
  assert.equal(r.capitalTax, 0)
  assert.equal(end({ ...lump, rate: -10 }).fundTax, 0)
})

test('losses do not offset between Korean funds, nor against US stocks', () => {
  const frames = [
    { date: '2027-01-04', fx: '1000', deposit: '30000000' },
    { date: '2027-01-05', fx: '1000', deposit: '0' },
  ].map((f, i) => ({
    ...f,
    prices: {
      A: i ? '150' : '100',
      B: i ? '50' : '100',
      VOO: i ? '160' : '100',
    },
  }))
  const weights = { A: 40, B: 40, VOO: 20 }
  const r = runLedger({ frames, weights, local: ['A', 'B'], tax: 'standard' })
    .rows[1]
  near(r.fundGain, 6_000_000)
  near(r.foreignGain, 3_600_000)
  near(r.fundTax, 924_000)
  near(r.capitalTax, 242_000)
  near(r.takeHome, r.value - 1_166_000)
})

test('distributions lose 15.4% in a general account and nothing in a sheltered one', () => {
  const frames = [
    { date: '2027-01-04', fx: '1000', deposit: '1000000', prices: { A: '10' } },
    {
      date: '2027-01-05',
      fx: '1000',
      deposit: '0',
      prices: { A: '10' },
      dividends: [{ id: 'A', perShare: '1', payDate: '2027-01-05' }],
    },
  ]
  const run = (account) =>
    runLedger({ frames, weights: { A: 100 }, local: ['A'], account }).rows[1]
  near(run('general').withheld, 15_400)
  near(run('general').value, 1_084_600)
  near(run('sheltered').withheld, 0)
  near(run('sheltered').value, 1_100_000)
  assert.throws(() =>
    runLedger({ frames, weights: { A: 100 }, account: 'sheltered' }),
  )
})

test('an ISA is taxed on the whole gain above its allowance after three years', () => {
  const isa = { ...lump, years: 3, rate: 20, account: 'isa' }
  const gain = 10_000_000 * (1.2 ** 3 - 1)
  near(end(isa).takeHome, 10_000_000 + gain - 0.099 * (gain - 2_000_000))
  near(
    end({ ...isa, account: 'isaPlus' }).takeHome,
    10_000_000 + gain - 0.099 * (gain - 4_000_000),
  )
  // Before that it is an ordinary account.
  const early = end({ ...lump, account: 'isa' })
  near(early.takeHome, 14_230_000)
  assert.match(saleNote({ ...lump, account: 'isa' }, early), /3년 전에 해지/)
})

test('a pension leaves uncredited deposits untaxed', () => {
  const p = { ...lump, rate: 0, account: 'pension' }
  // 4 of 10 million never had a credit; it is paid out first, over 8 years.
  // 500,000 won a year: 7 taxed years at 5.5% and 5 at 4.4%.
  near(end(p).takeHome, 10_000_000 - 500_000 * (7 * 0.055 + 5 * 0.044))
  assert.match(saleNote(p, end(p)), /72만~90만원은 별도/)
})

test('deposit limits are named, with the monthly amount that fits', () => {
  const p = { ...tiger, initial: 0, monthly: 50, years: 20 }
  assert.equal(problem({ ...p, account: 'pension' }), '')
  assert.match(problem({ ...p, account: 'isa' }), /모두 합쳐 1억원까지/)
  const fits = fittingMonthly({ ...p, account: 'isa' })
  assert.equal(fits, 41)
  assert.equal(problem({ ...p, account: 'isa', monthly: fits }), '')
  assert.notEqual(problem({ ...p, account: 'isa', monthly: fits + 1 }), '')
  const big = { ...tiger, initial: 1801, monthly: 0, account: 'pension' }
  assert.match(problem(big), /한 해 1,800만원까지/)
  assert.equal(fittingMonthly(big), null)
  assert.equal(problem({ ...big, initial: 1800 }), '')
})

test('US tickers and the US questions do not mix with these accounts', () => {
  assert.match(problem({ ...initial, account: 'isa' }), /VOO는 미국에 상장/)
  assert.match(problem({ ...tiger, tax: 'checked' }), /조건 직접 확인/)
  assert.notEqual(problem({ ...tiger, account: 'toString' }), '')
  assert.notEqual(problem({ ...tiger, account: 'irp' }), '')
  assert.equal(problem({ ...initial, tax: 'checked' }), '')
})

test('a plan moves to Korean funds with its weights and assumptions', () => {
  const plan = {
    ...initial,
    future: true,
    tax: 'checked',
    holdings: [
      { id: 'VOO', weight: 30 },
      { id: 'SPY', weight: 20 },
      { id: 'QQQ', weight: 50 },
    ],
    detail: {
      basis: 'price',
      years: 5,
      startFx: 1400,
      endFx: 1400,
      rates: {
        VOO: { price: 4, dividend: 1 },
        SPY: { price: 3, dividend: 1 },
        QQQ: { price: 6, dividend: 0.5 },
      },
    },
  }
  const next = koreanPlan(plan)
  assert.deepEqual(next.holdings, [
    { id: 'A360750', weight: 50 },
    { id: 'A133690', weight: 50 },
  ])
  assert.deepEqual(next.detail.rates.A133690, { price: 6, dividend: 0.5 })
  assert.equal(problem({ ...next, account: 'isa' }), '')
  assert.equal(
    koreanPlan({ ...initial, holdings: [{ id: 'AAPL', weight: 100 }] }),
    null,
  )
})

test('a Korean fund follows the same made-up prices as its US twin', () => {
  const us = simulate({ ...initial, holdings: [{ id: 'QQQ', weight: 100 }] })
  const kr = simulate(tiger)
  assert.deepEqual(
    us.input.frames.map((f) => f.prices.QQQ),
    kr.input.frames.map((f) => f.prices.A133690),
  )
})

test('looking at an earlier moment equals a plan that ends there', () => {
  for (const account of [undefined, 'isa', 'pension'])
    for (const years of [1, 3, 5]) {
      const long = { ...tiger, future: true, years: 10, account }
      const cut = cutAt(simulate(long), long, 12 * years)
      const short = simulate({ ...long, years })
      assert.deepEqual(cut.rows, short.rows)
      assert.equal(cut.investorAnnual, short.investorAnnual)
      assert.deepEqual(cut.assessment, short.assessment)
    }
})

test('periods count from the start and stop before the end', () => {
  const months = (n) =>
    Array.from({ length: n + 1 }, (_, i) => ({ date: String(i) }))
  assert.deepEqual(periodsOf(months(12)), [0])
  assert.deepEqual(periodsOf(months(120)), [12, 36, 60, 0])
  assert.deepEqual(periodsOf(months(480)), [60, 120, 240, 360, 0])
  const days = [
    '2023-01-31',
    '2024-01-30',
    '2024-02-01',
    '2026-01-30',
    '2026-02-02',
  ]
  const rows = days.map((date) => ({ date }))
  assert.equal(rowAfter(rows, 12, true), 1)
  assert.equal(rowAfter(rows, 36, true), 3)
  assert.equal(rowAfter(rows, 60, true), null)
})

test('a sale above 20 million won of income says more tax may follow', () => {
  const at = (rate) => ({ ...lump, initial: 4000, rate })
  assert.equal(isOverIncome(end(at(49))), false)
  const over = end({ ...at(50), initial: 4001 })
  assert.equal(isOverIncome(over), true)
  assert.match(saleNote(at(50), over), /종합소득세를 더 낼 수 있음/)
})

test('saved and shared plans keep the account; older ones stay general', () => {
  const p = { ...tiger, account: 'pension' }
  assert.equal(readConditions([p])[0].account, 'pension')
  assert.equal(readConditions([initial])[0].account, undefined)
  assert.equal(readConditions([{ ...initial, account: 'isa' }]).length, 0)
  assert.equal(
    readShare(shareHash({ kind: 'plan', plan: p })).plan.account,
    'pension',
  )
  const said = Object.fromEntries(contents({ kind: 'plan', plan: p }))
  assert.equal(said['종목'], 'TIGER 미국나스닥100 100%')
  assert.equal(said['계좌'], '연금저축')
})

test('the portfolio comparison uses the US twin, whose taxes it knows', () => {
  const s = begin({
    ...tiger,
    holdings: [
      { id: 'A133690', weight: 60 },
      { id: 'QQQ', weight: 40 },
    ],
  })
  assert.deepEqual(s.items[0].holdings, [{ id: 'QQQ', weight: 100 }])
  assert.ok(!Object.keys(s.rates).some(isKorean))
  assert.equal(isKnown('A133690'), false)
})
