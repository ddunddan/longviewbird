import assert from 'node:assert/strict'
import test from 'node:test'
import { compareAccounts } from '../src/accounts.ts'

// One KR-listed foreign equity fund. Only the 70% invested part gains 60%.
const sample = {
  product: 'kr',
  deposit: 10000000,
  years: 5,
  weight: 70,
  gain: 4200000,
  taxGain: 4200000,
  isa: 'basic',
  salary: 55000000,
  eligible: true,
  transfer: 0,
  days: 0,
}
const run = (changes) => compareAccounts({ ...sample, ...changes })
const change = (gain, overrides = {}) =>
  run({ gain, taxGain: gain, ...overrides })

test('ordinary sale and ISA maturity settle the same single position at different times', () => {
  const r = run({})
  assert.equal(r.general.balance, 14200000)
  assert.equal(r.general.tax, 646800)
  assert.equal(r.general.net, 13553200)
  assert.equal(r.isa.balance, 14200000)
  assert.equal(r.isa.tax, 217800)
  assert.equal(r.isa.net, 13982200)
  assert.equal(run({ isa: 'preferred' }).isa.tax, 19800)
  assert.equal(run({ isa: 'unknown' }).isa, null)
})
test('KR taxable gain uses the smaller increment and never credits losses as negative tax', () => {
  for (const [gain, taxGain] of [
    [4200000, 3000000],
    [3000000, 4200000],
  ]) {
    const r = run({ gain, taxGain })
    assert.equal(r.general.tax, 462000)
    assert.equal(r.isa.tax, 99000)
  }
  for (const [gain, taxGain] of [
    [-400000, 5000],
    [100, -20000],
    [0, 0],
  ]) {
    const r = run({ gain, taxGain })
    assert.equal(r.general.net, 10000000 + gain)
    assert.equal(r.isa.net, r.general.net)
  }
  const unknown = run({ taxGain: null })
  assert.equal(unknown.general.balance, 14200000)
  for (const row of [unknown.general, unknown.isa]) {
    assert.equal(row.tax, null)
    assert.equal(row.net, null)
  }
})
test('ISA thresholds and uncertain tiny settlements are not silently labelled zero', () => {
  for (const [isa, limit] of [
    ['basic', 2000000],
    ['preferred', 4000000],
  ]) {
    assert.equal(change(limit - 1, { isa }).isa.tax, 0)
    assert.equal(change(limit, { isa }).isa.tax, 0)
    assert.equal(change(limit + 1, { isa }).isa.net, null)
    assert.equal(change(limit + 11111, { isa }).isa.tax, null)
    assert.equal(change(limit + 11112, { isa }).isa.tax, 1100)
  }
  assert.equal(change(7142).general.tax, 0)
  assert.equal(change(7143).general.tax, 1100)
  assert.equal(change(20000000).general.tax, 3080000)
  assert.equal(change(20000001).general.net, null)
  assert.equal(change(20000001).isa.tax, 1782000)
})
test('new ISA cannot borrow future allowance or settle early, US listings never enter the KR comparison', () => {
  assert.equal(run({ deposit: 20000000, years: 3 }).isa.net, 23982200)
  assert.equal(run({ deposit: 20000001 }).isa, null)
  assert.equal(run({ years: 2 }).isa, null)
  for (const input of [
    { eligible: false },
    { product: 'us' },
    { product: 'other' },
    { eligible: 'true' },
    { weight: 0 },
    { deposit: NaN },
    { years: 1.1 },
    { gain: -7000001 },
    { taxGain: undefined },
  ]) {
    const r = run(input)
    assert.equal(r.general, null)
    assert.equal(r.isa, null)
    assert.ok(r.error)
  }
})

test('pension saving sale balance excludes credits and has no implied withdrawal', () => {
  const r = run({}).pension
  assert.equal(r.balance, 14200000)
  assert.equal(r.base, 6000000)
  assert.equal(r.credit, 900000)
  assert.equal(r.net, undefined)
  assert.equal(run({ salary: 55000001 }).pension.credit, 720000)
  assert.equal(run({ deposit: 5999999 }).pension.base, 5999999)
  assert.equal(run({ deposit: 6000000 }).pension.base, 6000000)
  assert.equal(run({ deposit: 18000000 }).pension.balance, 22200000)
  assert.equal(run({ deposit: 18000001 }).pension, null)
  assert.equal(run({ salary: null }).pension.credit, null)
  assert.equal(run({ product: 'us' }).pension, null)
})

test('IRP has a separate 70% gate and credits a maximum 9 million, never a stacked 15 million', () => {
  assert.equal(run({ weight: 71 }).irp, null)
  assert.equal(run({ weight: 71 }).pension.balance, 14200000)
  assert.equal(run({ weight: 70 }).irp.balance, 14200000)
  assert.equal(run({ weight: 69 }).irp.credit, 1350000)
  assert.equal(run({ salary: 55000001 }).irp.credit, 1080000)
  assert.equal(run({ salary: 0 }).irp.credit, null)
  assert.equal(run({ deposit: 8999999 }).irp.base, 8999999)
  assert.equal(run({ deposit: 9000000 }).irp.base, 9000000)
  assert.equal(run({ deposit: 9000001 }).irp.base, 9000000)
  assert.equal(run({ deposit: 18000001 }).irp, null)
  assert.equal(run({ product: 'us' }).irp, null)
})

test('ISA conversion uses after-tax maturity proceeds, only one timely payment and unfilled pension allowance', () => {
  const r = run({ transfer: 10000000, days: 60 })
  assert.equal(r.transfer.base, 7000000)
  assert.equal(r.transfer.extra, 1000000)
  assert.equal(r.transfer.remaining, 3982200)
  assert.equal(r.transfer.credit, 1050000)
  assert.equal(r.isa.net, 13982200)
  assert.equal(run({ transfer: 1000000 }).transfer.base, 1000000)
  assert.equal(run({ transfer: 13982200 }).transfer.remaining, 0)
  assert.equal(run({ transfer: 13982201 }).transfer, null)
  assert.equal(run({ transfer: 7000000, days: 61 }).transfer, null)
  assert.equal(run({ transfer: 1, days: -1 }).transfer, null)
  assert.equal(run({ transfer: 10000000, isa: 'unknown' }).transfer, null)
  assert.equal(run({ transfer: 10000000, taxGain: null }).transfer, null)
  assert.equal(run({ transfer: 10000000, salary: null }).transfer.credit, null)
  assert.equal(run({ transfer: 10000000, product: 'us' }).transfer, null)
  const high = change(30000000, {
    transfer: 30000001,
    days: 1,
    deposit: 20000000,
  })
  assert.equal(high.transfer.extra, 3000000)
  assert.equal(high.transfer.base, 9000000)
  assert.equal(high.transfer.credit, 1350000)
  assert.equal(high.pension, null)
})
