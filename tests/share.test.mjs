import assert from 'node:assert/strict'
import test from 'node:test'
import { initial, starter, themePlan } from '../src/demo.ts'
import { example as dividend } from '../src/dividend.ts'
import { example as fire } from '../src/fire.ts'
import { example as goal } from '../src/goal.ts'
import { example as harvest } from '../src/harvest.ts'
import { example as life } from '../src/life.ts'
import { example as pension } from '../src/pension.ts'
import { begin } from '../src/portfolio.ts'
import { contents, readShare, shareHash, shareName } from '../src/share.ts'
import { example as split } from '../src/split.ts'

const income = { id: 9, name: '임대 🏠', age: 50, kind: 'income', amount: 40 }
const all = {
  plan: {
    ...themePlan('SOXX', initial),
    tax: 'checked',
    checks: { residence: 'yes', broker: 'no' },
  },
  fire,
  life: { ...life, events: [...life.events, { ...income, years: 5 }] },
  portfolio: begin(initial),
  pension,
  split,
  harvest,
  goal,
  dividend,
}
const encoded = (value) =>
  Buffer.from(
    typeof value === 'string' ? value : JSON.stringify(value),
  ).toString('base64url')

test('every kind of link opens exactly what was sent', () => {
  assert.deepEqual(Object.keys(all).sort(), Object.keys(shareName).sort())
  for (const [kind, plan] of Object.entries(all)) {
    const hash = shareHash({ kind, plan })
    assert.match(hash, /^#\w+\?s=[\w-]+$/)
    assert.ok(hash.length < 2000, `${kind} ${hash.length}`)
    const back = readShare(hash)
    assert.equal(back.kind, kind)
    // Written again, the link is the same, so nothing was lost or added.
    assert.equal(shareHash(back), hash)
    assert.deepEqual(contents(back), contents({ kind, plan }))
  }
})
test('the sender sees every value that is inside the link', () => {
  // Changes one value at a time and expects the list to change with it.
  const other = (v) =>
    typeof v === 'number' ? v + 1 : typeof v === 'boolean' ? !v : v + 'x'
  const choices = {
    credit: 'high',
    isa: 'preferred',
    place: 'kr',
    route: 'renew',
    kind: 'in',
    tax: 'excluded',
    residence: 'no',
    broker: 'yes',
    ordinary: 'yes',
    income: 'yes',
    trades: 'yes',
    account: 'isaPlus',
  }
  // Numbered again when read, and always the same word.
  const silent = ['events.0.id', 'detail.basis']
  let checked = 0
  const walk = (root, node, path, look) => {
    for (const key of Object.keys(node)) {
      const at = [...path, key]
      const old = node[key]
      // Left out of the link altogether.
      if (old === undefined) continue
      if (old && typeof old === 'object') {
        walk(root, old, at, look)
        continue
      }
      if (silent.includes(at.join('.').replace(/events\.\d+/, 'events.0')))
        continue
      const before = JSON.stringify(look())
      const choice = choices[key]
      node[key] =
        typeof old === 'string' && choice && choice !== old
          ? choice
          : key === 'kind'
            ? 'out'
            : other(old)
      assert.notEqual(JSON.stringify(look()), before, at.join('.'))
      node[key] = old
      checked++
    }
  }
  const sheltered = { ...starter, years: 10, account: 'isa' }
  for (const [kind, plan] of [...Object.entries(all), ['plan', sheltered]]) {
    // What the link holds, not what the screen has around it.
    const inside = readShare(shareHash({ kind, plan })).plan
    walk(inside, inside, [], () => contents({ kind, plan: inside }))
  }
  assert.ok(checked > 100, String(checked))
})
test('nothing beyond the known values gets into a link', () => {
  const hash = shareHash({
    kind: 'goal',
    plan: { ...goal, email: 'a@b.c', note: '비밀' },
  })
  assert.equal(hash, shareHash({ kind: 'goal', plan: goal }))
  assert.throws(() => shareHash({ kind: 'goal', plan: { ...goal, goal: 0 } }))
})
test('links that were cut, changed or made up never open a plan', () => {
  const hash = shareHash({ kind: 'life', plan: all.life })
  const broken = { kind: 'life', plan: null }
  assert.deepEqual(readShare(hash.slice(0, -7)), broken)
  assert.deepEqual(readShare('#life?s='), broken)
  assert.deepEqual(readShare('#life?s=%E0%A4%A'), broken)
  assert.deepEqual(readShare('#life?s=' + 'A'.repeat(30_000)), broken)
  assert.deepEqual(readShare('#life?s=' + encoded('null')), broken)
  assert.deepEqual(readShare('#life?s=' + encoded(fire)), broken)
  assert.deepEqual(readShare('#fire?s=' + encoded({ ...fire, monthly: 1e9 })), {
    kind: 'fire',
    plan: null,
  })
  for (const name of ['constructor', '__proto__', 'daily'])
    assert.deepEqual(readShare(`#${name}?s=${encoded(fire)}`), {
      kind: 'plan',
      plan: null,
    })
  for (const plain of ['', '#fire', '#themes/semiconductor', '#main'])
    assert.equal(readShare(plain), null)
})
test('text a messenger adds or escapes does not break a link', () => {
  const hash = shareHash({ kind: 'goal', plan: goal })
  assert.deepEqual(readShare(hash + '&utm_source=x').plan, goal)
  assert.deepEqual(readShare(hash + '%3D').plan, goal)
})
