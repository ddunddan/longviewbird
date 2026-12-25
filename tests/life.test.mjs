import assert from 'node:assert/strict'
import test from 'node:test'
import {
  earliestRetire,
  effects,
  example,
  lasts,
  lifeCases,
  lifeIssue,
  mostSpend,
  presets,
  runLife,
} from '../src/life.ts'
import { example as fire, runFire } from '../src/fire.ts'

const run = (changes) => runLife({ ...example, ...changes })
const event = (kind, age, amount, id = 1) => ({
  id,
  name: kind,
  age,
  kind,
  amount,
})
// No growth and no raise, so every amount can be checked by hand.
const flat = {
  initial: 0,
  monthly: 100,
  raise: 0,
  growth: 0,
  after: 0,
  retire: 60,
  spend: 100,
  income: 0,
  events: [],
}
const man = (n) => n * 10_000

test('without events the plan equals the freedom date calculation', () => {
  const { rate, ...plan } = fire
  const r = runFire(fire)
  assert.equal(r.months % 12, 0)
  const life = runLife({
    ...plan,
    retire: fire.age + r.months / 12,
    events: [],
  })
  assert.equal(life.path.length, r.path.length)
  life.path.forEach((v, i) => assert.ok(Math.abs(v - r.path[i]) < 0.01, i))
  assert.equal(life.emptyAt, r.emptyAt)
})
test('a flat life saves, spends and runs out on the expected months', () => {
  // 30 years of 1,200만원 is 3.6억원, spent in 30 years from 60.
  const r = run(flat)
  assert.equal(r.atRetire, man(36000))
  assert.equal(r.emptyAt, 720)
  assert.equal(r.missing, man(100 * 120))
  assert.equal(r.left, 0)
  assert.equal(run({ ...flat, income: 40, incomeAge: 65 }).emptyAt, null)
})
test('each kind of event changes only what it says', () => {
  const at = (events) => run({ ...flat, events }).atRetire
  assert.equal(at([event('out', 40, 5000)]), man(31000))
  assert.equal(at([event('in', 40, 5000)]), man(41000))
  assert.equal(at([event('pause', 40, 2)]), man(33600))
  assert.equal(at([event('monthly', 50, 200)]), man(48000))
  assert.equal(at([event('monthly', 50, 0)]), man(24000))
  // Two breaks that overlap count once.
  assert.equal(
    at([event('pause', 40, 3), event('pause', 41, 1, 2)]),
    man(32400),
  )
  // After the last working day there is no deposit left to change.
  assert.equal(at([event('monthly', 70, 500)]), man(36000))
  // Money of the same day is counted before and after an event alike.
  const r = run({ ...flat, events: [event('out', 40, 5000)] })
  assert.equal(r.path[119], man(11900))
  assert.equal(r.path[120], man(7000))
})
test('a raise restarts from a new amount and goes on through a break', () => {
  const r = run({ ...flat, raise: 10, events: [event('monthly', 32, 100)] })
  assert.equal(Math.round(r.path[36]), man(1200 + 1320 + 1200))
  const rest = run({ ...flat, raise: 10, events: [event('pause', 31, 1)] })
  assert.equal(Math.round(rest.path[36]), man(1200 + 1452))
})
test('a cost above the savings is reported and the plan goes on', () => {
  const r = run({ ...flat, events: [event('out', 31, 5000)] })
  assert.deepEqual(r.shortages, [{ id: 1, month: 12, amount: man(3800) }])
  assert.equal(r.path[12], 0)
  assert.equal(r.path[13], man(100))
  // Money that arrives on the same day pays first, whatever the order.
  const same = run({
    ...flat,
    events: [event('out', 31, 5000), event('in', 31, 4000, 2)],
  })
  assert.deepEqual(same.shortages, [])
})
test('selling for an event pays the gains tax at the end of that year', () => {
  const plan = { ...flat, initial: 10000, monthly: 0, growth: 10, retire: 90 }
  const before = run(plan)
  const r = run({ ...plan, events: [event('out', 40, 10000)] })
  const share = 1 - man(10000) / before.path[120]
  const tax = 0.22 * (man(10000) * share - 2_500_000)
  assert.ok(tax > 0)
  const grown = (before.path[120] - man(10000)) * 1.1
  assert.ok(Math.abs(r.path[132] - (grown - tax)) < 0.01)
})
test('effects compare the plan with and without one event', () => {
  const p = {
    ...example,
    ...flat,
    events: [event('out', 40, 5000), event('out', 70, 1000, 2)],
  }
  const e = effects(p, runLife(p))
  // 3.5억원 left for spending lasts 350 months from 60.
  assert.deepEqual(e.get(1), {
    early: true,
    emptyWithout: 710,
    change: -man(5000),
  })
  assert.equal(e.get(2).early, false)
})
test('the earliest last day and the largest spending both last until 100', () => {
  const first = earliestRetire(example)
  assert.ok(lasts(run({ retire: first })))
  assert.ok(!lasts(run({ retire: first - 1 })))
  const most = mostSpend(example)
  assert.ok(lasts(run({ spend: most })))
  assert.ok(!lasts(run({ spend: most + 1 })))
  // 3.6억원 over 40 years is 75만원 a month.
  assert.equal(mostSpend({ ...example, ...flat }), 75)
  // A cost after the last day must be affordable too.
  const later = { ...example, ...flat, events: [event('out', 80, 12000)] }
  assert.equal(mostSpend(later), 50)
})
test('low and high cases keep the events', () => {
  const [low, mid, high] = lifeCases(example)
  assert.deepEqual(mid.plan, example)
  assert.deepEqual(low.plan.events, example.events)
  assert.ok(low.result.atRetire < mid.result.atRetire)
  assert.ok(mid.result.atRetire < high.result.atRetire)
})
test('wrong inputs name the event to fix', () => {
  assert.equal(lifeIssue(example), '')
  for (const c of [
    { age: 81 },
    { retire: 29 },
    { retire: 100 },
    { spend: 0 },
    { raise: 21 },
    { growth: NaN },
    { events: [event('out', 29, 100)] },
    { events: [event('pause', 40, 0)] },
    { events: [event('in', 40, 0)] },
    { events: [event('monthly', 40, -1)] },
    { events: Array.from({ length: 13 }, (_, i) => event('in', 40, 1, i)) },
  ])
    assert.ok(lifeIssue({ ...example, ...c }), JSON.stringify(c))
  assert.match(
    lifeIssue({ ...example, events: [event('out', 40, NaN)] }),
    /^out/,
  )
  for (const [i, e] of presets.entries())
    assert.equal(
      lifeIssue({ ...example, events: [{ ...e, id: i, age: 40 }] }),
      '',
    )
})
