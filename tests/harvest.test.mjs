import assert from 'node:assert/strict'
import test from 'node:test'
import { example, harvestIssue, runHarvest, saleFor } from '../src/harvest.ts'

const close = (a, b, t = 0.01) => assert.ok(Math.abs(a - b) <= t, `${a} ${b}`)

test('the sale realizes exactly the exemption or everything there is', () => {
  // One third of the value is gain, so 7.5m won holds 2.5m won of it.
  close(saleFor(30_000_000, 20_000_000).sold, 7_500_000)
  assert.deepEqual(saleFor(10_000_000, 9_000_000), {
    gain: 1_000_000,
    sold: 10_000_000,
  })
  assert.equal(saleFor(9_000_000, 10_000_000).sold, 0)
  assert.equal(saleFor(0, 0).sold, 0)
})

test('without costs each full year saves 22% of 2.5m won', () => {
  const r = runHarvest({ ...example, fee: 0 })
  assert.equal(r.used, 9)
  close(r.more, 9 * 550_000)
  close(r.once.value, r.each.value)
})

test('one year, no gain and high costs do not look like a saving', () => {
  assert.equal(runHarvest({ ...example, years: 1 }).more, 0)
  const flat = runHarvest({ ...example, cost: 3000, growth: 0 })
  assert.equal(flat.used, 0)
  assert.equal(flat.more, 0)
  assert.ok(runHarvest({ ...example, growth: 1, fee: 5 }).more < 0)
})

test('a small account that never owes tax gains nothing', () => {
  const r = runHarvest({ ...example, value: 100, cost: 90, monthly: 1, fee: 0 })
  assert.equal(r.once.tax, 0)
  assert.equal(r.more, 0)
})

test('inputs that cannot be calculated are explained', () => {
  assert.equal(harvestIssue(example), '')
  assert.equal(harvestIssue({ ...example, value: 0, cost: 0 }), '')
  for (const change of [
    { value: 0 },
    { cost: 0 },
    { value: 1.5 },
    { value: 0, cost: 0, monthly: 0 },
    { years: 0 },
    { growth: NaN },
    { fee: -1 },
    { fee: 6 },
  ])
    assert.ok(harvestIssue({ ...example, ...change }), JSON.stringify(change))
  assert.throws(() => runHarvest({ ...example, years: 41 }))
})
