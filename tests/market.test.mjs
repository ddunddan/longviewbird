import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { parseMarket, coverage, backtest } from '../src/market.ts'

const plan = {
  weights: { XYZ: 100 },
  initial: 1000000,
  monthly: 100000,
  start: '2024-01',
  end: '2024-04',
  fixed: false,
}
function fixture() {
  const dates = []
  for (
    let t = Date.UTC(2024, 0, 1);
    t <= Date.UTC(2024, 4, 15);
    t += 86400000
  ) {
    const d = new Date(t)
    if (![0, 6].includes(d.getUTCDay()))
      dates.push(d.toISOString().slice(0, 10))
  }
  const series = (v) => Object.fromEntries(dates.map((d) => [d, v]))
  return {
    version: 1,
    asOf: '2024-05-15',
    source: 'Synthetic test',
    sessions: dates,
    fx: series('1000'),
    instruments: {
      XYZ: {
        prices: series('100'),
        adjusted: series('8'),
        splits: {},
        dividends: [],
      },
    },
  }
}

test('ignore adjusted prices, pay once per complete month and skip initial ex-date', () => {
  const m = fixture()
  m.instruments.XYZ.dividends.push(
    { date: '2024-01-31', perShare: '8', payDate: null },
    { date: '2024-04-29', perShare: '20', payDate: '2024-05-01' },
  )
  const result = backtest(parseMarket(m), plan)
  assert.equal(result.first, '2024-01-31')
  assert.equal(result.last, '2024-04-30')
  assert.equal(result.assumed, 0)
  assert.equal(result.pending, 1)
  assert.equal(result.investorAnnual, 0)
  assert.deepEqual(
    result.ledger.map((t) => t.date),
    ['2024-01-31', '2024-02-29', '2024-03-29', '2024-04-30'],
  )
  const last = result.rows.at(-1)
  assert.equal(last.paid, 1300000)
  assert.equal(last.value, 1300000)
  assert.equal(last.positions.XYZ.shares, 13)
  assert.equal(last.takeHome, null)
  assert.throws(() => backtest(m, { ...plan, end: '2024-05' }), /공통/)
})
test('stop at the latest common inception, never synthesize pre-listing observations', () => {
  const m = fixture()
  const short = structuredClone(m.instruments.XYZ)
  for (const d of m.sessions)
    if (d < '2024-03-13') {
      delete short.prices[d]
      delete short.adjusted[d]
    }
  m.instruments.SHORT = short
  assert.equal(coverage(m, ['SHORT', 'XYZ']).first, '2024-03-13')
  assert.throws(
    () => backtest(m, { ...plan, weights: { XYZ: 50, SHORT: 50 } }),
    /공통/,
  )
  const valid = backtest(m, {
    ...plan,
    weights: { XYZ: 50, SHORT: 50 },
    start: '2024-03',
  })
  assert.equal(valid.first, '2024-03-29')
  assert.equal(valid.rows.at(-1).paid, 1100000)
})
test('market quality gates reject invalid decimal, session hole, missing payment and duplicates', () => {
  const m = fixture()
  const a = m.instruments.XYZ
  a.prices['2024-03-22'] = 'NaN'
  assert.throws(() => parseMarket(m), /원종가/)
  delete a.prices['2024-03-22']
  assert.throws(() => parseMarket(m), /수정종가/)
  delete a.adjusted['2024-03-22']
  assert.throws(() => backtest(m, plan), /누락/)
  a.prices['2024-03-22'] = '100'
  a.adjusted['2024-03-22'] = '8'
  const event = { date: '2024-03-21', perShare: '2', payDate: '2024-03-23' }
  a.dividends.push(event)
  assert.throws(() => backtest(m, plan), /지급일 종가/)
  a.dividends.push(event)
  assert.throws(() => parseMarket(m), /중복/)
})
for (const [name, run] of [
  ['parseMarket', parseMarket],
  ['backtest', (m) => backtest(m, plan)],
]) {
  test(name + ' rejects ambiguous or repeated payments for one ex-date', () => {
    const m = fixture()
    const event = { date: '2024-02-16', perShare: '1', payDate: '2024-02-21' }
    const unknown = { ...event, payDate: null }
    const pending = { ...event, payDate: '2024-05-01' }
    for (const pair of [
      [unknown, event],
      [event, unknown],
      [unknown, unknown],
      [event, { ...event, perShare: '2' }],
      [unknown, pending],
      [pending, pending],
    ]) {
      m.instruments.XYZ.dividends = pair
      assert.throws(() => run(m), /중복/, JSON.stringify(pair))
    }
  })
}
test('distinct known pay dates share the same ex-date entitlement', () => {
  const m = fixture()
  m.instruments.XYZ.dividends = [
    { date: '2024-02-16', perShare: '1', payDate: '2024-02-21' },
    { date: '2024-02-16', perShare: '2', payDate: '2024-02-16' },
  ]
  const result = backtest(parseMarket(m), plan)
  const last = result.rows.at(-1)
  assert.equal(last.grossDiv, 30000)
  assert.equal(last.withheld, 4500)
  assert.equal(last.value, 1325500)
  assert.equal(result.assumed, 0)
})
test('missing FX never uses future information, and after four days stops', () => {
  const m = fixture()
  for (const d of ['2024-02-16', '2024-02-19']) delete m.fx[d]
  m.fx['2024-02-20'] = '1234'
  const result = backtest(m, plan)
  assert.equal(result.carried['2024-02-19'], '2024-02-15')
  assert.equal(result.rows.find((r) => r.date === '2024-02-19').fx, 1000)
  delete m.fx['2024-02-15']
  assert.throws(() => backtest(m, plan), /4일/)
  const fixed = backtest(m, { ...plan, fixed: true })
  assert.equal(fixed.rows.at(-1).fxEffect, 0)
})
test('XIRR has no holding period if first capital arrives on the final day', () => {
  const result = backtest(fixture(), { ...plan, start: '2024-03', initial: 0 })
  assert.equal(result.investorAnnual, null)
  assert.equal(result.rows.at(-1).unit, 1)
})
test('published H.10 snapshot contains only attributed positive rates and source metadata', () => {
  const file = JSON.parse(readFileSync('public/h10-krw.json', 'utf8'))
  assert.match(file.url, /^https:\/\/www\.federalreserve\.gov\//)
  const days = Object.keys(file.fx)
  assert.ok(days.length > 7500)
  assert.equal(file.first, days[0])
  assert.equal(file.last, days.at(-1))
  assert.ok(
    days.every((d, i) => (!i || days[i - 1] < d) && Number(file.fx[d]) > 0),
  )
  assert.ok(!file.instruments)
})

test('daily asset series are never part of the public deployment', () => {
  const dir = new URL('../dist/', import.meta.url)
  if (!existsSync(dir)) return
  const files = readdirSync(dir, { recursive: true }).map(String)
  assert.deepEqual(
    files.filter((f) => /\.(csv|gz|json|parquet|sqlite|db)$/i.test(f)),
    ['h10-krw.json'],
  )
  for (const f of files.filter((f) => /\.(html|js|json)$/.test(f))) {
    const contents = readFileSync(new URL(f, dir), 'utf8')
    assert.doesNotMatch(
      contents,
      /"prices":\{"\d{4}-\d\d-\d\d"|\/Users\/|file:\/\/|query1\.finance\.yahoo\.com/,
    )
  }
})

test('no dividend rights, estimates or payment checks before the first funded close', () => {
  const m = fixture()
  const a = m.instruments.XYZ
  a.dividends = [
    { date: '2024-02-01', perShare: '1', payDate: null },
    { date: '2024-02-29', perShare: '2', payDate: '2024-05-03' },
    { date: '2024-03-01', perShare: '3', payDate: null },
  ]
  const zero = { ...plan, initial: 0 }
  const result = backtest(parseMarket(m), zero)
  assert.deepEqual([result.assumed, result.pending], [1, 0])
  assert.equal(result.rows.at(-1).grossDiv, 3000)
  a.dividends[0].payDate = '2024-02-03'
  assert.doesNotThrow(() => backtest(parseMarket(m), zero))
  assert.throws(() => backtest(m, plan), /지급일 종가/)
})

test('reject declared adjusted input at file and symbol level before applying actions', () => {
  for (const scope of ['file', 'symbol']) {
    const m = fixture()
    const a = m.instruments.XYZ
    a.dividends.push({ date: '2024-02-29', perShare: '1', payDate: null })
    const record = scope === 'file' ? m : a
    record.priceBasis = 'adjusted'
    assert.throws(() => parseMarket(m), /원종가/)
    assert.throws(() => backtest(m, plan), /원종가/)
    record.priceBasis = 'raw'
    assert.equal(backtest(parseMarket(m), plan).rows.at(-1).grossDiv, 10000)
  }
})

test('identical price columns with a dividend require confirmation of raw closes', () => {
  const m = fixture()
  const a = m.instruments.XYZ
  a.adjusted = Object.fromEntries(m.sessions.map((d) => [d, '100.00']))
  a.dividends.push({ date: '2024-02-29', perShare: '1', payDate: null })
  assert.throws(() => parseMarket(m), /수정종가/)
  assert.throws(() => backtest(m, plan), /수정종가/)
  a.priceBasis = 'raw'
  assert.equal(backtest(parseMarket(m), plan).rows.at(-1).grossDiv, 10000)
})

test('XIRR is not limited to a log growth of 40 on short paths', () => {
  const m = fixture()
  m.instruments.XYZ.prices['2024-02-29'] = '3000'
  const result = backtest(parseMarket(m), { ...plan, end: '2024-02' })
  const expected = 30 ** (365 / 29) - 1
  assert.ok(Math.abs(result.investorAnnual / expected - 1) < 1e-12)
})

test('an unrepresentable XIRR is distinct from having no holding period', () => {
  const m = fixture()
  m.instruments.XYZ.prices['2024-02-29'] = '0.001'
  const result = backtest(parseMarket(m), { ...plan, end: '2024-02' })
  assert.equal(result.investorAnnual, null)
  assert.equal(result.rateIssue, 'precision')
  assert.equal(
    backtest(m, { ...plan, start: '2024-03', initial: 0 }).rateIssue,
    'duration',
  )
})

test('a common period cannot use disjoint histories, missing sessions or an unfinished month', () => {
  const m = fixture()
  const other = structuredClone(m.instruments.XYZ)
  m.instruments.NEW = other
  for (const d of m.sessions) {
    const a = d < '2024-03-01' ? other : m.instruments.XYZ
    delete a.prices[d]
    delete a.adjusted[d]
  }
  parseMarket(m)
  assert.throws(
    () => backtest(m, { ...plan, weights: { XYZ: 50, NEW: 50 } }),
    /공통/,
  )
  assert.equal(backtest(m, { ...plan, end: '2024-02' }).last, '2024-02-29')
  const recent = { ...plan, weights: { NEW: 100 }, start: '2024-03' }
  assert.equal(backtest(m, recent).last, '2024-04-30')
  assert.throws(() => backtest(m, { ...recent, end: '2024-05' }), /공통/)
  delete other.prices['2024-04-30']
  delete other.adjusted['2024-04-30']
  assert.throws(() => backtest(parseMarket(m), recent), /2024-04-30/)
})
