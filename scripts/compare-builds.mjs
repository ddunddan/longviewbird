// Give two running builds the same inputs and require identical results.
// Use it when a change should touch only wording or layout:
//   node scripts/compare-builds.mjs <baseline origin> <candidate origin>
// Monthly plans are compared by the exported ledger JSON and the settlement
// text; daily examples by the figure, data line and profit breakdown.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const base = {
  initial: 1000,
  monthly: 50,
  years: 10,
  fixed: false,
  future: false,
  rate: 5,
  tax: 'standard',
}
const hold = (pairs) => pairs.map(([id, weight]) => ({ id, weight }))
export const plans = [
  {
    ...base,
    holdings: hold([
      ['VOO', 60],
      ['QQQ', 40],
    ]),
  },
  {
    ...base,
    holdings: hold([
      ['VOO', 60],
      ['QQQ', 40],
    ]),
    future: true,
    rate: 0,
    years: 1,
  },
  {
    ...base,
    holdings: hold([['VOO', 100]]),
    future: true,
    rate: 50,
    years: 1,
    monthly: 0,
    tax: 'excluded',
  },
  {
    ...base,
    holdings: hold([
      ['SCHD', 20],
      ['AAPL', 20],
      ['MSFT', 20],
      ['NVDA', 20],
      ['SMH', 20],
    ]),
    years: 3,
    fixed: true,
  },
  // Above the 20 million won dividend line: no after-tax amount.
  {
    ...base,
    holdings: hold([['SCHD', 100]]),
    initial: 100000,
    monthly: 100000,
  },
  {
    ...base,
    holdings: hold([
      ['QQQ', 70],
      ['SPY', 30],
    ]),
    future: true,
    rate: -50,
    years: 5,
  },
  {
    ...base,
    holdings: hold([['NVDA', 100]]),
    initial: 0,
    monthly: 1,
    years: 1,
  },
]
const squash = (s) => s.replace(/\s+/g, ' ').trim()

async function collect(browser, origin) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true,
  })
  const page = await context.newPage()
  await page.goto(origin + '/')
  await page.evaluate(
    (v) => localStorage.setItem('longviewbird:demo:2', JSON.stringify(v)),
    plans,
  )
  const monthly = []
  for (let i = 0; i < plans.length; i++) {
    await page.goto(origin + '/')
    await page.locator('.figure').waitFor()
    await page.getByRole('button', { name: /저장한 조건/ }).click()
    await page.locator('.savedItem').nth(i).locator('button').first().click()
    await page.locator('.figure').waitFor()
    await page
      .locator('footer')
      .getByRole('button', { name: '거래 원장' })
      .click()
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: '전체 JSON' }).click(),
    ])
    const json = await readFile(await file.path(), 'utf8')
    await page.keyboard.press('Escape')
    await page.locator('.receipt summary').click()
    monthly.push({
      figure: await page.locator('.figure').innerText(),
      receipt: squash(await page.locator('.receipt').innerText()),
      ledger: createHash('sha256').update(json).digest('hex'),
    })
  }
  const daily = []
  const read = async () => {
    await page.locator('.events.breakdown').waitFor()
    daily.push({
      figure: await page.locator('.figure').innerText(),
      data: squash(await page.locator('.events.dataset').first().innerText()),
      breakdown: squash(await page.locator('.events.breakdown').innerText()),
    })
  }
  await page.goto(origin + '/#daily')
  await read()
  await page.getByRole('button', { name: 'LVB 전체' }).click()
  await page
    .locator('.figure')
    .filter({ hasNotText: daily[0].figure })
    .waitFor()
  await read()
  await context.close()
  return { monthly, daily }
}

const [baseline, candidate] = process.argv.slice(2)
assert.ok(
  baseline && candidate,
  'usage: compare-builds.mjs <baseline> <candidate>',
)
const browser = await chromium.launch()
try {
  const before = await collect(browser, baseline)
  const after = await collect(browser, candidate)
  before.monthly.forEach((row, i) => {
    assert.deepEqual(after.monthly[i], row, 'monthly plan ' + i)
    console.log(
      `monthly ${i}: ${row.figure} · ledger ${row.ledger.slice(0, 12)} · same`,
    )
  })
  before.daily.forEach((row, i) => {
    assert.deepEqual(after.daily[i], row, 'daily case ' + i)
    console.log(`daily ${i}: ${row.figure} · same`)
  })
  console.log(
    `Identical results for ${plans.length} monthly plans and 2 daily cases.`,
  )
} finally {
  await browser.close()
}
