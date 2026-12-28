import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const answer = (page: Page) => page.locator('.pensionMonthly')
async function edit(page: Page) {
  if (!(await page.getByLabel('받고 싶은 월 배당').isVisible()))
    await page.locator('.accountInputs > summary').click()
}
async function audit(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .withRules(['label-content-name-mismatch', 'target-size'])
    .analyze()
  expect(
    result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
  ).toEqual([])
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
}
test.beforeEach(({ page }) =>
  page.clock.setFixedTime(new Date('2026-12-26T12:00:00')),
)

test('월 배당 100만원에 필요한 돈과 받는 때를 본다', async ({ page }, info) => {
  await page.goto('/#fire')
  await page.getByRole('button', { name: '월 배당 목표' }).click()
  await expect(page).toHaveURL(/#dividend$/)
  await expect(answer(page)).toHaveText('2044년 2월')
  await expect(page.locator('.pensionFlow')).toContainText('403,361,345원')
  await expect(page.locator('main')).toContainText('1억원으로는 매달 247,917원')
  await expect(page.locator('main')).toContainText('1,000만원을 넘습니다')
  await expect(page.locator('.dividendOver')).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({
    path: 'docs/dividend-' + info.project.name + '.png',
    fullPage: true,
  })
  const graph = page.getByRole('slider')
  await graph.focus()
  await page.keyboard.press('End')
  await expect(graph).toHaveAttribute(
    'aria-valuetext',
    /^27년 2개월 뒤 · 월 배당 1,414,\d+원 · 목표 1,000,000원$/,
  )
  await page.locator('.accountNotes summary').click()
  await expect(page.locator('.accountNotes')).toContainText(
    'KR-DIVIDEND-2027.1',
  )
  await edit(page)
  await audit(page)
  await page.getByRole('button', { name: '적용: 5년 앞당기려면' }).click()
  await expect(page.getByLabel('매월 투자')).toHaveValue('173')
  await expect(answer(page)).toBeInViewport()
  await expect(answer(page)).toHaveText('2039년 2월')
})

test('한도를 넘는 목표는 세금이 더 나올 수 있다고 알린다', async ({ page }) => {
  await page.goto('/#dividend')
  await edit(page)
  await page.getByLabel('받고 싶은 월 배당').fill('141')
  await expect(page.locator('.dividendOver')).toHaveCount(0)
  await expect(page.locator('main')).toContainText(
    '뒤부터는 한 해 세전 배당이 2,000만원을 넘어',
  )
  await page.getByLabel('받고 싶은 월 배당').fill('200')
  await expect(page.locator('.dividendOver')).toContainText('28,235,294원')
  await expect(page.locator('.dividendOver')).toContainText('1,416,667원까지')
  await expect(answer(page)).toContainText('빨라야')
  await expect(page.locator('main')).toContainText('적어도 806,722,689원')
  await audit(page)
  await page.getByLabel('배당을 받는 ETF').selectOption('kr')
  await expect(page.locator('.dividendOver')).toContainText('15.4%만')
  await expect(page.locator('.dividendOver')).toContainText('1,410,000원까지')
})

test('배당률이 바뀌거나 닿지 않는 경우와 저장', async ({ page }) => {
  await page.goto('/#dividend')
  await edit(page)
  await page.getByLabel('주가 상승률').fill('1')
  await expect(page.locator('.pensionTop')).toContainText('바뀝니다')
  await page.getByLabel('모아 둔 투자금').fill('90000')
  await expect(answer(page)).toHaveText('지금 바로')
  await page.getByLabel('모아 둔 투자금').fill('0')
  await page.getByLabel('매월 투자').fill('1')
  await page.getByLabel('배당 성장률').fill('0')
  await expect(answer(page)).toHaveText('아직 닿지 않습니다')
  await expect(page.getByText('20년 안에 받으려면')).toBeVisible()
  await page.getByLabel('지금 배당률').fill('0')
  await expect(page.getByRole('alert')).toContainText('배당률은')
  await page.getByRole('button', { name: '예시로 초기화' }).click()
  await page.getByRole('button', { name: '계획 저장' }).click()
  await expect(page.locator('.keepBar')).toContainText('월 배당 목표 1')
})
