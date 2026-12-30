import { readFileSync } from 'node:fs'
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { us } from './us'

const sheet = (page: Page) => page.getByRole('dialog', { name: '결과 공유' })
const answer = (page: Page) => page.locator('.pensionMonthly')
const picture = (page: Page) => sheet(page).getByRole('img')
/** Everything a card has to repeat from the screen behind it. */
const shown = (page: Page) =>
  page
    .locator(
      '.pensionMonthly, .pensionFlow dd, .folioTop li > b, .folioTop .pensionGap b',
    )
    .allInnerTexts()
const plain = (text: string) => text.replace(/\s+/g, ' ').trim()

async function edit(page: Page) {
  const inputs = page.locator('.accountInputs')
  if (!(await inputs.evaluate((e: HTMLDetailsElement) => e.open)))
    await inputs.locator('> summary').click()
}
/** Opens the dialog and returns the link it copies. */
async function copy(page: Page) {
  await page
    .getByRole('button', { name: '결과 공유', exact: true })
    .first()
    .click()
  await sheet(page).getByRole('button', { name: '링크 복사' }).click()
  await expect(sheet(page)).toContainText('링크를 복사했습니다')
  return page.evaluate(() => (window as unknown as { copied: string }).copied)
}
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-26T12:00:00'))
  // Keeps the visitor's own clipboard out of the test.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          ;(window as unknown as { copied: string }).copied = text
        },
      },
    })
  })
})

const cases: [string, [string, string][]][] = [
  ['fire', [['매달 쓸 돈', '330']]],
  // Out of reach, and more than the tax limit.
  [
    'fire',
    [
      ['매월 투자', '1'],
      ['연 수익률', '0'],
    ],
  ],
  ['life', [['매월 투자', '30']]],
  ['portfolio', [['매월 투자', '77']]],
  ['pension', [['매월 납입', '140']]],
  ['split', [['넣는 기간', '20']]],
  ['harvest', [['다시 사는 비용', '5']]],
  ['goal', [['목표 금액', '15000']]],
  ['dividend', [['받고 싶은 월 배당', '200']]],
]
for (const [kind, values] of cases) {
  test(`${kind} ${values[0].join(' ')}: 그림과 링크가 화면과 같다`, async ({
    page,
    context,
  }) => {
    await page.goto('/#' + kind)
    await edit(page)
    for (const [name, value] of values)
      await page.getByLabel(name, { exact: true }).fill(value)
    const before = (await shown(page)).map(plain)
    expect(before.length).toBeGreaterThan(2)
    const link = await copy(page)
    const card = plain((await picture(page).getAttribute('aria-label'))!)
    for (const text of before) expect(card).toContain(text.replace(/\.$/, ''))

    const other = await context.newPage()
    await other.clock.setFixedTime(new Date('2026-12-26T12:00:00'))
    const seen: string[] = []
    other.on('request', (r) => seen.push(r.url()))
    await other.goto(link)
    await expect(other.locator('.keepBar')).toContainText('공유받은 조건입니다')
    expect((await shown(other)).map(plain)).toEqual(before)
    // The conditions reach neither the server nor the address bar.
    const secret = link.split('?s=')[1]
    expect(secret.length).toBeGreaterThan(40)
    expect(seen.filter((url) => url.includes(secret.slice(0, 40)))).toEqual([])
    await expect.poll(() => new URL(other.url()).hash).toBe('#' + kind)
    await other.close()
  })
}

test('시뮬레이터 결과를 그림으로 저장하고 링크로 연다', async ({
  page,
  context,
}, info) => {
  await page.goto(us)
  const link = await copy(page)
  await expect(picture(page)).toHaveAttribute('aria-label', /108,547,241원/)
  await expect(picture(page)).toHaveAttribute('aria-label', /가상으로 만든/)
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    sheet(page).getByRole('button', { name: '이미지 저장' }).click(),
  ])
  expect(file.suggestedFilename()).toBe('longviewbird-plan-2026-12-26.png')
  const png = readFileSync(await file.path())
  expect(png.subarray(1, 4).toString()).toBe('PNG')
  expect(png.readUInt32BE(16)).toBe(1080)
  expect(png.length).toBeGreaterThan(40_000)
  await page.goto('/#goal')
  await page.getByRole('button', { name: '결과 공유' }).click()
  await expect(
    sheet(page).getByRole('button', { name: '이미지 저장' }),
  ).toBeEnabled()
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: 'docs/share-' + info.project.name + '.png' })
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze()
  expect(
    result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
  ).toEqual([])

  const other = await context.newPage()
  await other.goto(link)
  await expect(other.locator('.periodNotice').first()).toContainText(
    '공유받은 조건입니다',
  )
  await expect.poll(() => new URL(other.url()).hash).toBe('')
  await expect(other.locator('.figure')).toContainText('116,975,216')
})

test('받은 링크는 저장하거나 처음 값으로 돌릴 수 있다', async ({ page }) => {
  await page.goto('/#goal')
  await edit(page)
  await page.getByLabel('지금 나이').fill('27')
  const link = await copy(page)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '예시로 초기화' }).click()
  await expect(page.getByLabel('지금 나이')).toHaveValue('30')
  // Pasted into the tab that is already open.
  await page.evaluate((hash) => (location.hash = hash), new URL(link).hash)
  await expect(page.locator('.keepBar')).toContainText('공유받은 조건입니다')
  await expect(page.getByLabel('지금 나이')).toHaveValue('27')
  await page.getByRole('button', { name: '계획 저장' }).click()
  await expect(page.locator('.keepBar')).toContainText('1억 모으기 1')
  await page.getByRole('button', { name: '예시로 초기화' }).click()
  await expect(page.locator('.keepBar')).not.toContainText('공유받은')
})

test('읽을 수 없는 링크는 예시를 보여주고 알린다', async ({ page }) => {
  await page.goto('/#fire?s=eyJhZ2UiOjMw')
  await expect(page.locator('.keepBar')).toContainText(
    '공유 링크를 읽을 수 없어',
  )
  await expect(answer(page)).toHaveText('2044년 12월')
  await page.goto('/#nothing?s=abc')
  await expect(page.locator('.periodNotice').first()).toContainText(
    '공유 링크를 읽을 수 없어',
  )
})

test('복사할 수 없으면 주소를 보여주고, 다른 앱에는 그림과 함께 보낸다', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined })
    Object.assign(Navigator.prototype, {
      canShare: () => true,
      share: async (data: ShareData) => {
        ;(window as unknown as { sent: object }).sent = {
          text: data.text,
          type: data.files![0].type,
        }
      },
    })
  })
  await page.goto('/#dividend')
  await page.getByRole('button', { name: '결과 공유' }).click()
  await sheet(page).getByRole('button', { name: '링크 복사' }).click()
  await expect(sheet(page).getByLabel('공유 링크')).toHaveValue(
    /\/#dividend\?s=[\w-]+$/,
  )
  await sheet(page).getByRole('button', { name: '다른 앱으로 보내기' }).click()
  const sent = await page.evaluate(
    () => (window as unknown as { sent: { text: string; type: string } }).sent,
  )
  expect(sent.type).toBe('image/png')
  expect(sent.text).toContain('2044년 2월')
  expect(sent.text).toContain('/#dividend?s=')
})

test.describe('처음 온 사람', () => {
  test.use({ storageState: { cookies: [], origins: [] } })
  test('받은 결과 위에 질문 팝업을 띄우지 않는다', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: '바로 둘러보기' }).click()
    const link = await copy(page)
    await page.evaluate(() => localStorage.clear())
    await page.goto('about:blank')
    await page.goto(link)
    await expect(page.locator('.periodNotice').first()).toContainText(
      '공유받은 조건입니다',
    )
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
})
