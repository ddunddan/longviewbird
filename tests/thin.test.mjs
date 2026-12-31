import assert from 'node:assert/strict'
import test from 'node:test'
import { strideOf, thin } from '../src/thin.ts'

const wave = Array.from(
  { length: 2957 },
  (_, i) => Math.sin(i / 90) * 10 + (i % 2),
)
test('a short line keeps every day', () => {
  assert.deepEqual(thin([3, 1, 2], 300), [0, 1, 2])
  assert.deepEqual(thin([5], 300), [0])
  assert.equal(strideOf(250, 800), 1)
})
test('a long line leaves room between days on any width', () => {
  for (const width of [210, 300, 802]) {
    const days = thin(wave, width)
    assert.ok(days.length <= width / 3 + 4, `${width} ${days.length}`)
    assert.ok(days.length > width / 7)
    assert.deepEqual(
      days,
      [...new Set(days)].sort((a, b) => a - b),
    )
  }
})
test('the ends, the extremes and the marked days are never left out', () => {
  const spiked = [...wave]
  spiked[1001] = 99
  spiked[2002] = -99
  const days = thin(spiked, 210, [777, 1234, -1, 9999])
  for (const day of [0, 777, 1001, 1234, 2002, 2956])
    assert.ok(days.includes(day), String(day))
  assert.ok(days.every((day) => day >= 0 && day < spiked.length))
})
