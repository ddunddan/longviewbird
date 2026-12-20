import assert from 'node:assert/strict'
import test from 'node:test'
import { runLedger } from '../src/engine.ts'

function frame(
  date,
  { fx = '1000', deposit = '0', prices = { VOO: '100' }, ...actions } = {},
) {
  return { date, fx, deposit, prices, ...actions }
}

function simulate(frames, weights = { VOO: 100 }) {
  return runLedger({ weights, frames, tax: 'standard' })
}

function near(actual, expected, tolerance = 1e-8) {
  assert.equal(typeof actual, 'number')
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `Expected ${expected}, received ${actual}`,
  )
}

function amounts(row, expected) {
  for (const [key, value] of Object.entries(expected)) {
    assert.equal(typeof row[key], 'number', key)
    assert.ok(
      Math.abs(row[key] - value) <= 1e-8,
      `${key}: expected ${value}, received ${row[key]}`,
    )
  }
}

test('split keeps cost basis and the ex-date balance fixes entitlement before the new buy', () => {
  const { rows, ledger } = simulate([
    frame('2025-01-31', { fx: '1300', deposit: '1300000' }),
    frame('2025-02-28', {
      fx: '1400',
      deposit: '700000',
      prices: { VOO: '50' },
      splits: { VOO: '2' },
      dividends: [{ id: 'VOO', perShare: '2', payDate: '2025-03-31' }],
    }),
    frame('2025-03-31', {
      fx: '1500',
      deposit: '900000',
      prices: { VOO: '60' },
    }),
    frame('2025-04-30', { fx: '1500' }),
  ])
  const [start, exDate, payment, exit] = rows
  amounts(start, {
    paid: 1300000,
    usdPaid: 1000,
    value: 1300000,
    unit: 1,
    gain: 0,
  })
  near(start.positions.VOO.shares, 10)
  // 10 shares become 20, then the contribution buys 10 more. The $40
  // entitlement uses 20 shares and only enters the value when paid.
  amounts(exDate, {
    grossDiv: 0,
    withheld: 0,
    netDiv: 0,
    cost: 2000000,
    usd: 1500,
    value: 2100000,
    unit: 14 / 13,
  })
  near(exDate.positions.VOO.shares, 30)
  // Pay-date FX is 1,500. After $6 withholding, $34 buys 17/30 shares and
  // the final contribution buys 10 shares. Basis includes the $34 once.
  amounts(payment, {
    paid: 2900000,
    usdPaid: 2100,
    grossDiv: 60000,
    withheld: 9000,
    netDiv: 51000,
    usdDiv: 34,
    cost: 2951000,
    usdCost: 2134,
    usd: 2434,
    value: 3651000,
    gain: 700000,
    taxBase: 0,
    capitalTax: 0,
    takeHome: 3651000,
    unit: (14 / 13) * (2751000 / 2100000),
    fxEffect: 3651000 - (20 + 140 / 13 + 150 / 13 + 17 / 30) * 78000,
  })
  near(payment.positions.VOO.shares, 40 + 17 / 30)
  // With a taxable gain at exit, the reinvested KRW 51,000 still counts as basis.
  amounts(exit, {
    value: 6085000,
    cost: 2951000,
    gain: 3134000,
    taxBase: 634000,
    capitalTax: 139480,
    takeHome: 5945520,
  })

  assert.deepEqual(
    ledger.map(({ date, kind }) => [date, kind]),
    [
      ['2025-01-31', 'buy'],
      ['2025-02-28', 'split'],
      ['2025-02-28', 'buy'],
      ['2025-03-31', 'reinvest'],
      ['2025-03-31', 'buy'],
    ],
  )
  const split = ledger[1]
  assert.equal(split.id, 'VOO')
  assert.equal(split.shares, '20')
  assert.equal(split.cost, '1300000')
  assert.equal(split.usdCost, '1000')
  const reinvest = ledger[3]
  assert.equal(reinvest.id, 'VOO')
  assert.equal(reinvest.cost, '2051000')
  assert.equal(reinvest.usdCost, '1534')
  near(Number(reinvest.shares), 30 + 17 / 30)
})

test('new deposits follow target weights without rebalancing the existing shares', () => {
  const { rows } = simulate(
    [
      frame('2025-01-31', {
        deposit: '1000000',
        prices: { VOO: '100', QQQ: '100' },
      }),
      frame('2025-02-28', {
        deposit: '1000000',
        prices: { VOO: '200', QQQ: '50' },
      }),
    ],
    { VOO: 50, QQQ: 50 },
  )
  const end = rows[1]
  near(end.positions.VOO.shares, 7.5)
  near(end.positions.QQQ.shares, 15)
  amounts(end, {
    paid: 2000000,
    value: 2250000,
    gain: 250000,
    unit: 1.25,
    fxEffect: 0,
  })
})

test('with no initial principal, performance starts at the first contribution', () => {
  const { rows } = simulate([
    frame('2025-01-31'),
    frame('2025-02-28', { deposit: '800000', prices: { VOO: '80' } }),
    frame('2025-03-31', { prices: { VOO: '100' } }),
  ])
  amounts(rows[0], { paid: 0, usd: 0, value: 0, cost: 0, unit: 1 })
  amounts(rows[1], { paid: 800000, value: 800000, cost: 800000, unit: 1 })
  amounts(rows[2], { paid: 800000, value: 1000000, gain: 200000, unit: 1.25 })
})

test('capital-gains deduction applies once after combining gains and losses', () => {
  const { rows } = simulate(
    [
      frame('2025-01-31', {
        deposit: '10000000',
        prices: { VOO: '120', QQQ: '80' },
      }),
      frame('2025-02-28', { prices: { VOO: '220', QQQ: '40' } }),
      frame('2025-03-31', { prices: { VOO: '210', QQQ: '40' } }),
      frame('2025-04-30', { prices: { VOO: '210.00002', QQQ: '40' } }),
      frame('2025-05-31', { prices: { VOO: '100', QQQ: '40' } }),
    ],
    { VOO: 60, QQQ: 40 },
  )
  // Each symbol starts with 50 shares. QQQ has a KRW 2 million loss.
  amounts(rows[1], {
    gain: 3000000,
    taxBase: 500000,
    capitalTax: 110000,
    takeHome: 12890000,
  })
  amounts(rows[2], {
    gain: 2500000,
    taxBase: 0,
    capitalTax: 0,
    takeHome: 12500000,
  })
  amounts(rows[3], {
    gain: 2500001,
    taxBase: 1,
    capitalTax: 0.22,
    takeHome: 12500000.78,
  })
  amounts(rows[4], {
    gain: -3000000,
    taxBase: 0,
    capitalTax: 0,
    takeHome: 7000000,
  })
})

test('an FX decline can turn a dollar gain into a won loss', () => {
  const { rows } = simulate([
    frame('2025-01-31', { deposit: '5000000' }),
    frame('2025-02-28', { fx: '500', prices: { VOO: '150' } }),
  ])
  amounts(rows[1], {
    usd: 7500,
    usdCost: 5000,
    cost: 5000000,
    value: 3750000,
    fxEffect: -3750000,
    gain: -1250000,
    capitalTax: 0,
    takeHome: 3750000,
    unit: 0.75,
  })
})

test('the fixed-FX comparison recomputes dividend entitlement from its own shares', () => {
  const { rows } = simulate([
    frame('2025-01-31', { deposit: '1000000' }),
    frame('2025-02-28', { fx: '1500', deposit: '600000' }),
    frame('2025-03-31', {
      fx: '2000',
      dividends: [{ id: 'VOO', perShare: '10', payDate: '2025-03-31' }],
    }),
  ])
  // The second contribution buys 4 shares at the observed rate and 6 at
  // the fixed rate. Those 14 and 16 eligible shares earn different dividends.
  amounts(rows[2], {
    usd: 1519,
    usdDiv: 119,
    value: 3038000,
    fixedValue: 1736000,
    fxEffect: 1302000,
  })
})

test('gross dividends are compared with the annual limit before withholding', () => {
  const { rows } = simulate([
    frame('2025-01-31', { deposit: '10000000' }),
    frame('2025-02-28', {
      dividends: [{ id: 'VOO', perShare: '200', payDate: '2025-02-28' }],
    }),
    frame('2025-03-31', {
      dividends: [{ id: 'VOO', perShare: '0.001', payDate: '2025-03-31' }],
    }),
    frame('2026-01-31'),
  ])
  // 100 shares × $200 × KRW 1,000 reaches exactly KRW 20 million.
  amounts(rows[1], {
    grossDiv: 20000000,
    withheld: 3000000,
    netDiv: 17000000,
    takeHome: 27000000,
  })
  amounts(rows[2], {
    grossDiv: 20000270,
    withheld: 3000040.5,
    netDiv: 17000229.5,
  })
  assert.equal(rows[2].takeHome, null)
  assert.equal(rows[3].takeHome, null)
})

test('the gross dividend limit uses calendar-year payments even if entitlement came earlier', () => {
  const { rows } = simulate([
    frame('2025-11-28', { deposit: '10000000' }),
    frame('2025-12-15', {
      dividends: [{ id: 'VOO', perShare: '120', payDate: '2025-12-15' }],
    }),
    frame('2025-12-31', {
      dividends: [{ id: 'VOO', perShare: '50', payDate: '2026-01-02' }],
    }),
    frame('2026-01-02'),
  ])
  // The second entitlement is calculated on 202 shares, giving $10,100.
  // Each year's payments are below KRW 20 million.
  // The December quote excludes an unsettled distribution. Only the
  // pre-sale valuation is known until payment in January.
  amounts(rows[2], { grossDiv: 12000000, value: 20200000 })
  assert.equal(rows[2].takeHome, null)
  assert.equal(rows[2].unpaid, true)
  assert.equal(rows[2].limitYear, null)
  assert.equal(rows[3].annualGross, 10100000)
  amounts(rows[3], {
    grossDiv: 22100000,
    netDiv: 18785000,
    cost: 28785000,
    takeHome: 28785000,
  })
})

test('incomplete and invalid market observations are rejected', () => {
  const start = frame('2025-01-31', { deposit: '1000000' })
  assert.throws(() => simulate([start], { VOO: 99 }), 'invalid weight sum')
  const input = { weights: { VOO: 100 }, frames: [start] }
  assert.throws(
    () => runLedger({ ...input, account: 'isa' }),
    'unsupported account',
  )
  assert.throws(
    () => runLedger({ ...input, priceBasis: 'adjusted' }),
    'adjusted prices would double-count actions',
  )

  const invalidFrames = [
    ['nonexistent calendar date', frame('2025-02-29')],
    ['duplicate date', frame('2025-01-31')],
    ['out-of-order date', frame('2025-01-30')],
    ['zero FX', frame('2025-02-28', { fx: '0' })],
    ['non-finite FX', frame('2025-02-28', { fx: 'Infinity' })],
    ['missing price', frame('2025-02-28', { prices: {} })],
    ['negative price', frame('2025-02-28', { prices: { VOO: '-1' } })],
    ['negative deposit', frame('2025-02-28', { deposit: '-1' })],
    ['nonpositive split', frame('2025-02-28', { splits: { VOO: '0' } })],
    [
      'negative dividend',
      frame('2025-02-28', {
        dividends: [{ id: 'VOO', perShare: '-1', payDate: '2025-02-28' }],
      }),
    ],
    [
      'payment date is before entitlement',
      frame('2025-02-28', {
        dividends: [{ id: 'VOO', perShare: '1', payDate: '2025-01-31' }],
      }),
    ],
    [
      'payment-date observation is missing within the horizon',
      frame('2025-02-28', {
        dividends: [{ id: 'VOO', perShare: '1', payDate: '2025-03-03' }],
      }),
    ],
  ]
  for (const [label, invalid] of invalidFrames) {
    assert.throws(() => simulate([start, invalid, frame('2025-03-31')]), label)
  }
})

test('reject an overflowing balance instead of exporting a non-finite number as null', () => {
  const frames = Array.from({ length: 10 }, (_, i) => {
    const date = '2025-01-' + String(i + 1).padStart(2, '0')
    return frame(date, {
      prices: { VOO: '0.' + '0'.repeat(39) + '1' },
      deposit: i ? '0' : '1000000',
      dividends: [{ id: 'VOO', perShare: '1000000000000000', payDate: date }],
    })
  })
  assert.throws(() => simulate(frames), /계산 범위/)
})

test('unadjusted price and inverse share split keep basis and value invariant', () => {
  const { rows } = simulate([
    frame('2026-01-01', { deposit: '1234567' }),
    frame('2026-01-02', { splits: { VOO: '0.1' }, prices: { VOO: '1000' } }),
    frame('2026-01-03', { splits: { VOO: '10' } }),
  ])
  for (const row of rows)
    amounts(row, {
      value: 1234567,
      cost: 1234567,
      gain: 0,
      unit: 1,
      fxEffect: 0,
    })
  assert.equal(rows[0].positions.VOO.shares, rows[2].positions.VOO.shares)
})

test('do not apply the same dividend record twice', () => {
  const div = { id: 'VOO', perShare: '5', payDate: '2026-01-02' }
  assert.throws(
    () =>
      simulate([
        frame('2026-01-01', { deposit: '2000000' }),
        frame(div.payDate, { dividends: [div, div] }),
      ]),
    /중복/,
  )
})

test('unmodeled tax situation never leaks an assumed exit tax or final amount', () => {
  const { rows } = runLedger({
    weights: { VOO: 100 },
    tax: 'excluded',
    frames: [
      frame('2026-01-01', { deposit: '30000000' }),
      frame('2026-02-01', { prices: { VOO: '200' } }),
    ],
  })
  const end = rows.at(-1)
  assert.equal(end.gain, 30000000)
  for (const key of [
    'deduction',
    'taxBase',
    'capitalTax',
    'localTax',
    'incomeTax',
    'takeHome',
    'netProfit',
    'totalTax',
  ])
    assert.equal(end[key], null, key)
})

test('30 artificial calendar years with 360 month-end buys, 30 payouts and six splits', () => {
  const frames = [frame('1995-12-31', { deposit: '10000000' })]
  const dayMs = 86400000
  for (let t = Date.UTC(1996, 0, 1); t < Date.UTC(2026, 0, 1); t += dayMs) {
    const day = new Date(t)
    const date = day.toISOString().slice(0, 10)
    const year = day.getUTCFullYear() - 1995
    const price = (100 * 1.02 ** year) / 2 ** Math.floor(year / 5)
    const f = frame(date, {
      prices: { VOO: price.toFixed(14) },
      deposit: new Date(t + dayMs).getUTCDate() === 1 ? '500000' : '0',
    })
    if (date.endsWith('-01-01') && year % 5 === 0) f.splits = { VOO: '2' }
    if (date.endsWith('-12-31'))
      f.dividends = [
        { id: 'VOO', perShare: (price * 0.05).toFixed(14), payDate: date },
      ]
    frames.push(f)
  }
  const { rows, ledger } = simulate(frames)
  assert.equal(ledger.filter((e) => e.kind === 'buy').length, 361)
  assert.equal(ledger.filter((e) => e.kind === 'split').length, 6)
  assert.equal(ledger.filter((e) => e.kind === 'reinvest').length, 30)
  // Price changes on Jan 1. Only the first eleven deposits earn the December payout.
  const annual = 1.02 * 1.0425
  const terminal =
    1e7 * annual ** 30 +
    (5e5 * (11 * 1.0425 + 1) * (annual ** 30 - 1)) / (annual - 1)
  const end = rows.at(-1)
  near(end.paid, 190000000)
  near(end.value, terminal, 0.0001)
  near(end.unit, annual ** 30, 1e-11)
  near(end.fxEffect, 0)
  const y2020 = rows.find((r) => r.date === '2020-12-31')
  const y2021 = rows.find((r) => r.date === '2021-12-31')
  near(y2020.annualGross, 19402003.74890865, 0.0001)
  near(y2021.annualGross, 20931620.68640202, 0.0001)
  assert.equal(y2020.limitYear, null)
  assert.equal(end.limitYear, '2021')
  assert.equal(end.takeHome, null)
})
