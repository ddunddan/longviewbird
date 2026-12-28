import assert from 'node:assert/strict'
import test from 'node:test'
import { initial } from '../src/demo.ts'
import { example as fire } from '../src/fire.ts'
import { example as life } from '../src/life.ts'
import { example as pension } from '../src/pension.ts'
import { begin } from '../src/portfolio.ts'
import { example as split } from '../src/split.ts'
import { example as harvest } from '../src/harvest.ts'
import { example as goal } from '../src/goal.ts'
import { example as dividend } from '../src/dividend.ts'
import {
  addKeep,
  describe,
  fileText,
  isSame,
  maxKeeps,
  readConditions,
  readFile,
  readKeeps,
  readPlan,
  renamed,
  replaced,
  report,
} from '../src/keep.ts'

const all = {
  fire,
  life,
  pension,
  portfolio: begin(initial),
  split,
  harvest,
  goal,
  dividend,
}
const kinds = Object.keys(all)
const every = () =>
  kinds.reduce((list, kind) => addKeep(list, kind, all[kind]), [])
const copy = (v) => JSON.parse(JSON.stringify(v))

test('every kind of plan comes back exactly as it was saved', () => {
  const list = readKeeps(copy(every()))
  assert.equal(list.length, 8)
  for (const k of list) {
    assert.deepEqual(k.plan, all[k.kind])
    assert.ok(isSame(k, all[k.kind]))
    assert.match(describe(k), /매월|년/)
  }
})
test('saving never keeps a plan that cannot be calculated', () => {
  assert.equal(readPlan('fire', { ...fire, monthly: NaN }), null)
  assert.equal(readPlan('fire', { ...fire, monthly: '100' }), null)
  assert.equal(readPlan('life', { ...life, events: 'x' }), null)
  assert.equal(readPlan('life', { ...life, events: [null] }), null)
  const [event] = life.events
  for (const wrong of [{ kind: 'gift' }, { name: 3 }, { age: 20 }])
    assert.equal(
      readPlan('life', { ...life, events: [{ ...event, ...wrong }] }),
      null,
    )
  assert.equal(readPlan('pension', { ...pension, credit: 'toString' }), null)
  assert.equal(readPlan('pension', { ...pension, reinvest: 1 }), null)
  for (const wrong of [
    { items: [] },
    { items: [...split.items, split.items[0]] },
    { items: [{ pension: 50, isa: 60, route: 'keep' }] },
    { items: [{ pension: 50, isa: 0, route: 'constructor' }] },
    { items: [null] },
    { isa: 'toString' },
    { harvest: 1 },
  ])
    assert.equal(readPlan('split', { ...split, ...wrong }), null)
  assert.equal(readPlan('harvest', { ...harvest, cost: 0 }), null)
  assert.equal(readPlan('goal', { ...goal, goal: '10000' }), null)
  assert.equal(
    readPlan('dividend', { ...dividend, place: 'constructor' }),
    null,
  )
  const s = all.portfolio
  assert.equal(readPlan('portfolio', { ...s, items: [] }), null)
  assert.equal(readPlan('portfolio', { ...s, rates: {} }), null)
  assert.equal(
    readPlan('portfolio', {
      ...s,
      items: [
        { holdings: [{ id: 'constructor', weight: 100 }], rebalance: false },
      ],
    }),
    null,
  )
  assert.throws(() => addKeep([], 'fire', { ...fire, age: 200 }))
})
test('unknown fields and unused assumptions are left out', () => {
  assert.deepEqual(readPlan('fire', { ...fire, script: 'x' }), fire)
  const s = copy(all.portfolio)
  s.rates.TSLA = { price: 7, dividend: 0, drop: 50 }
  assert.deepEqual(readPlan('portfolio', s), all.portfolio)
})
test('names are numbered, can be changed and never become empty', () => {
  let list = addKeep(addKeep([], 'fire', fire), 'fire', { ...fire, age: 31 })
  assert.deepEqual(
    list.map((k) => k.name),
    ['경제적 자유 2', '경제적 자유 1'],
  )
  list = renamed(list, list[0].id, '  우리 집 계획 ')
  assert.equal(list[0].name, '우리 집 계획')
  assert.equal(renamed(list, list[0].id, '   ')[0].name, '우리 집 계획')
  const next = replaced(list, list[1].id, { ...fire, monthly: 1 })
  assert.equal(next[1].plan.monthly, 1)
  assert.equal(next[1].id, list[1].id)
  assert.deepEqual(next[0], list[0])
})
test('a file moves everything to an empty browser and repeats nothing', () => {
  const text = fileText([initial], every())
  const first = readFile(text, [], [])
  assert.equal(first.tally.added, 9)
  assert.equal(fileText(first.plans, first.keeps), text)
  const again = readFile(text, first.plans, first.keeps)
  assert.deepEqual(again.tally, { added: 0, known: 9, broken: 0, full: 0 })
  assert.deepEqual(again.keeps, first.keeps)
})
test('a plan changed on another device is added next to the old one', () => {
  const here = every()
  const there = replaced(copy(here), here[0].id, {
    ...here[0].plan,
    monthly: 7,
  })
  const { keeps, tally } = readFile(fileText([], there), [], here)
  assert.equal(tally.added, 1)
  assert.equal(keeps.length, 9)
  assert.equal(new Set(keeps.map((k) => k.id)).size, 9)
  assert.deepEqual(keeps.slice(0, 8), here)
})
test('broken entries and full lists are counted instead of hidden', () => {
  const [good] = every()
  const many = Array.from({ length: maxKeeps + 2 }, (_, i) => ({
    ...good,
    id: 'k' + i,
    name: 'n' + i,
  }))
  const file = JSON.stringify({
    app: 'longviewbird',
    version: 1,
    plans: [{ holdings: [null] }, initial],
    keeps: [null, { kind: '__proto__', plan: {} }, ...many],
  })
  const { plans, keeps, tally } = readFile(file, [], [])
  assert.equal(plans.length, 1)
  assert.equal(keeps.length, maxKeeps)
  assert.deepEqual(tally, {
    added: maxKeeps + 1,
    known: 0,
    broken: 3,
    full: 2,
  })
  assert.match(report(tally), /31개를 가져왔습니다.*3개는 제외.*2개는 넣지/)
})
test('other files are refused with a reason', () => {
  for (const text of ['', 'null', '[]', '{"app":"other","version":1}'])
    assert.throws(() => readFile(text, [], []), /저장 파일이 아닙니다/)
  assert.throws(
    () => readFile('{"app":"longviewbird","version":2}', [], []),
    /더 새로운 버전/,
  )
})
test('conditions of the first version still open without its tax rate', () => {
  const old = { ...initial, tax: undefined, levy: 100 }
  assert.deepEqual(copy(readConditions([old], true)), [
    copy({ ...initial, tax: 'standard' }),
  ])
  assert.equal(readConditions([old]).length, 0)
  assert.deepEqual(readConditions('x'), [])
})
