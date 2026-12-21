import assert from 'node:assert/strict'
import test from 'node:test'
import * as catalog from '../src/themeCatalog.ts'
import * as demo from '../src/demo.ts'
const { themes, findFund } = catalog

test('요청한 12개 테마를 모두 다루고 순서와 식별자가 고유하다', () => {
  assert.deepEqual(
    themes.map((t) => t.name),
    [
      '항공우주·방산',
      '반도체',
      '데이터센터',
      'AI',
      '바이오',
      '생활필수품',
      '금융',
      '에너지',
      '수산·양식',
      '농업',
      '물',
      '운송',
    ],
  )
  assert.equal(new Set(themes.map((t) => t.id)).size, themes.length)
  for (const t of themes) assert.match(t.id, /^[a-z]+$/)
})

test('allow only editorial descriptions and identity metadata in all 12 themes', () => {
  const items = themes.flatMap((t) => t.funds)
  assert.equal(items.length, 24)
  assert.equal(new Set(items.map((f) => f.ticker)).size, 24)
  assert.ok(
    themes.every((t) => t.funds.length <= 3 && (t.funds.length || t.none)),
  )
  assert.equal(findFund('FIW').theme.id, 'water')
  assert.equal(findFund('SRVR').conditional, true)
  assert.equal(findFund('NONE'), undefined)
  assert.doesNotMatch(
    JSON.stringify(themes),
    /https?:|%|usdMillions|expense|spread|top10/,
  )
  for (const f of items) {
    assert.deepEqual(Object.keys(f).sort(), [
      'caution',
      'conditional',
      'exposure',
      'inception',
      'ticker',
    ])
    assert.equal(typeof f.conditional, 'boolean')
    assert.match(f.ticker, /^[A-Z]{2,5}$/)
    assert.equal(new Date(f.inception).toISOString().slice(0, 10), f.inception)
    assert.ok(f.exposure && f.caution)
  }
})

test('all fund forecasts start at 0%, keep deposits, require explicit assumptions and never invent history', () => {
  for (const { ticker } of themes.flatMap((t) => t.funds)) {
    const p = demo.themePlan(ticker, {
      ...demo.initial,
      initial: 55,
      monthly: 7,
      years: 1,
    })
    assert.deepEqual(p.holdings, [{ id: ticker, weight: 100 }])
    assert.deepEqual(p.detail.rates, { [ticker]: { price: 0, dividend: 0 } })
    const end = demo.simulate(p).rows.at(-1)
    assert.equal(end.paid, 1390000)
    assert.equal(end.value, 1390000)
    assert.equal(end.takeHome, null)
    if (ticker !== 'SMH')
      assert.throws(() => demo.simulate({ ...p, future: false }), /가상 과거/)
  }
})

test('inception guard excludes earlier quotes, split and ex-date even when paid later', () => {
  const prices = {
    '2011-12-19': '900',
    '2011-12-20': '100',
    '2011-12-21': '80',
  }
  const item = {
    prices,
    adjusted: prices,
    splits: { '2011-12-19': '2' },
    dividends: [{ date: '2011-12-19', payDate: '2011-12-21', perShare: '1' }],
  }
  const m = { instruments: { SMH: item, X: item } }
  const { market, excluded } = catalog.limitHistory(m)
  assert.equal(excluded.SMH, '2011-12-19')
  assert.equal(market.instruments.SMH.prices['2011-12-19'], undefined)
  assert.deepEqual(market.instruments.SMH.splits, {})
  assert.deepEqual(market.instruments.SMH.dividends, [])
  assert.equal(market.instruments.X.prices['2011-12-19'], '900')
  assert.equal(market.instruments.SMH.prices['2011-12-20'], '100')
  assert.throws(
    () =>
      catalog.limitHistory({
        instruments: { FIW: { ...item, prices: { '1999-01-01': '1' } } },
      }),
    /설정일/,
  )
})
