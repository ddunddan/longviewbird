import assert from 'node:assert/strict'
import test from 'node:test'
import { example, runSplit, shareIssue, splitIssue } from '../src/split.ts'
import { example as lifeExample, lifeIssue } from '../src/life.ts'
import { splitLife } from '../src/links.ts'

const flat = { ...example, growth: 0 }
const item = (pension, isa, route = 'keep') => ({ pension, isa, route })
const close = (a, b, t = 0.01) => assert.ok(Math.abs(a - b) <= t, `${a} ${b}`)

test('without growth only the pension credit and the pension tax remain', () => {
  const general = runSplit(flat, item(0, 0))
  assert.equal(general.total, 360_000_000)
  assert.equal(general.taxes, 0)
  const r = runSplit(flat, item(50, 0))
  // 15% of 6m won for 30 years, then every credited won is taxed when paid.
  assert.equal(r.refunds, 27_000_000)
  assert.equal(r.pension.value, 180_000_000)
  close(r.pension.tax, 6_000_000 * (10 * 0.055 + 10 * 0.044 + 10 * 0.033))
  close(r.total, 360_000_000 + r.refunds - r.pension.tax)
})

test('money above the yearly credit comes out untaxed', () => {
  const r = runSplit({ ...flat, monthly: 150 }, item(150, 0))
  assert.equal(r.refunds, 27_000_000)
  // 12m of 18m won a year never got a credit and is paid out first. The last
  // ten years are all taxable, 18m won each, and so above the 15m won limit.
  close(r.pension.tax, 180_000_000 * 0.165)
  assert.ok(r.pension.over)
  const none = runSplit({ ...flat, credit: 'none' }, item(50, 0))
  assert.equal(none.pension.tax, 0)
  assert.equal(none.refunds, 0)
})

test('the ISA stops at 100m won and the rest goes to the general account', () => {
  const r = runSplit(flat, item(0, 100))
  assert.equal(r.paid.isa, 100_000_000)
  assert.equal(r.paid.general, 260_000_000)
  assert.equal(r.full, 101)
  assert.equal(runSplit({ ...flat, years: 8 }, item(0, 100)).full, null)
})

test('an ISA is renewed only when the next contract also lasts three years', () => {
  const count = (years) =>
    runSplit({ ...example, years }, item(0, 100, 'renew')).renewed
  assert.deepEqual([3, 5, 6, 8, 9].map(count), [0, 0, 1, 1, 2])
  // Three years of deposits return, up to what the first year still allows.
  const r = runSplit({ ...flat, years: 6 }, item(0, 100, 'renew'))
  assert.equal(r.isa.value, 8_000_000 + 36_000_000)
  assert.equal(r.general.value, 28_000_000)
})

test('money moved from an ISA raises the credit limit by a tenth', () => {
  const s = { ...flat, years: 6 }
  const r = runSplit(s, item(50, 50, 'pension'))
  assert.equal(r.moved, 18_000_000)
  // Six normal years, and 1.8m more in the year of the transfer.
  assert.equal(r.refunds, 0.15 * (6 * 6_000_000 + 1_800_000))
  // An account opened by the transfer waits five years from that moment.
  const late = runSplit({ ...s, age: 60 }, item(0, 50, 'pension'))
  assert.equal(late.pension.start, 68)
  assert.equal(runSplit({ ...s, age: 60 }, item(50, 0)).pension.start, 66)
  assert.equal(runSplit({ ...s, age: 30 }, item(50, 0)).pension.start, 55)
})

test('the ISA taxes only the gain above its allowance', () => {
  const basic = runSplit(example, item(0, 50))
  const more = runSplit({ ...example, isa: 'preferred' }, item(0, 50))
  close(basic.isa.tax, 0.099 * (basic.isa.value - 100_000_000 - 2_000_000))
  close(basic.isa.tax - more.isa.tax, 0.099 * 2_000_000)
})

test('using the yearly exemption or reinvesting refunds never leaves less', () => {
  for (const p of [item(0, 0), item(50, 0), item(50, 50, 'renew')]) {
    const base = runSplit(example, p).total
    assert.ok(runSplit({ ...example, harvest: true }, p).total >= base)
    assert.ok(runSplit({ ...example, reinvest: true }, p).total >= base)
  }
})

test('impossible splits are explained and not calculated', () => {
  assert.equal(splitIssue(example), '')
  for (const change of [
    { age: 81 },
    { monthly: 0 },
    { years: 2 },
    { growth: 21 },
    { payout: 9 },
    { years: NaN },
  ])
    assert.ok(splitIssue({ ...example, ...change }), JSON.stringify(change))
  assert.match(shareIssue(example, item(60, 50)), /110만원/)
  assert.match(shareIssue({ ...example, monthly: 400 }, item(151, 0)), /1,800/)
  assert.match(shareIssue({ ...example, monthly: 400 }, item(0, 167)), /2,000/)
  assert.match(shareIssue({ ...example, age: 18 }, item(0, 10)), /19세/)
  assert.throws(() => runSplit(example, item(60, 50)))
})

test('a life plan takes the pension as income and counts no deposit twice', () => {
  const p = item(50, 30)
  const { plan, event } = splitLife(example, p, lifeExample, true)
  assert.equal(lifeIssue(plan), '')
  assert.equal(plan.monthly, 50)
  assert.equal(plan.raise, 0)
  assert.equal(plan.growth, 5)
  const r = runSplit(example, p)
  assert.equal(event.amount, Math.floor(r.pension.monthly / 10_000))
  assert.deepEqual([event.age, event.years], [60, 30])
  assert.deepEqual(
    plan.events.map((e) => e.name),
    ['연금저축'],
  )
  // With transfers, the ISA money is already inside the pension.
  assert.equal(
    splitLife(example, item(50, 30, 'pension'), lifeExample, true).plan.monthly,
    20,
  )
  // A second hand-over replaces the pension and keeps the other events.
  const again = splitLife(
    example,
    item(0, 0),
    { ...plan, events: [...lifeExample.events, { ...event, id: 9 }] },
    false,
  )
  assert.equal(again.event, null)
  assert.equal(again.plan.events.length, lifeExample.events.length)
  const old = splitLife({ ...example, age: 70, years: 5 }, p, lifeExample, true)
  assert.equal(lifeIssue(old.plan), '')
})
