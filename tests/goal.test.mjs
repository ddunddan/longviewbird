import assert from 'node:assert/strict'
import test from 'node:test'
import {
  afterTax,
  deadlines,
  example,
  goalCases,
  goalIssue,
  monthlyFor,
  runGoal,
} from '../src/goal.ts'

test('without growth the goal is a plain division', () => {
  const r = runGoal({ ...example, value: 0, growth: 0 })
  assert.equal(r.months, 100)
  assert.equal(r.twice, 200)
  // Nothing was gained, so nothing is taxed.
  assert.equal(r.netMonths, 100)
  assert.equal(monthlyFor({ ...example, value: 0, growth: 0 }, 60), 167)
})
test('selling is taxed at 22% above 2.5m won', () => {
  assert.equal(afterTax({ value: 12_500_000, paid: 10_000_000 }), 12_500_000)
  assert.equal(afterTax({ value: 13_500_000, paid: 10_000_000 }), 13_280_000)
  assert.equal(afterTax({ value: 9_000_000, paid: 10_000_000 }), 9_000_000)
  const r = runGoal(example)
  assert.ok(r.netMonths > r.months)
})
test('money that is already there or never comes', () => {
  assert.equal(runGoal({ ...example, value: 10_000 }).months, 0)
  const never = { ...example, monthly: 0, growth: 0 }
  const r = runGoal(never)
  assert.deepEqual([r.months, r.netMonths, r.twice], [null, null, null])
  assert.equal(r.path.length, 1 + 12 * 70)
  // A deadline still has an answer.
  assert.equal(deadlines(never)[0].monthly, 250)
})
test('a faster rate never arrives later, and marks stay in order', () => {
  const months = goalCases(example).map((c) => c.months)
  assert.deepEqual(
    months,
    [...months].sort((a, b) => b - a),
  )
  const { marks } = runGoal({ ...example, goal: 20_000 })
  assert.deepEqual(
    marks.map((m) => m.goal),
    [5000, 10_000, 20_000, 30_000, 50_000, 100_000],
  )
})
test('inputs that cannot be calculated are explained', () => {
  assert.equal(goalIssue(example), '')
  for (const change of [
    { goal: 99 },
    { goal: 1.5 },
    { age: 81 },
    { value: 0, monthly: 0 },
    { monthly: NaN },
    { raise: -1 },
    { growth: 21 },
  ])
    assert.ok(goalIssue({ ...example, ...change }), JSON.stringify(change))
  assert.throws(() => runGoal({ ...example, goal: 0 }))
})
