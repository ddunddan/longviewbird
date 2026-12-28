import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const answer = (page: Page) => page.locator('.pensionMonthly')
async function edit(page: Page) {
  if (!(await page.getByLabel('지금 나이').isVisible()))
    await page.locator('.accountInputs > summary').click()
}
test.beforeEach(({ page }) =>
  page.clock.setFixedTime(new Date('2026-12-26T12:00:00')),
)

test('1억이 모이는 때와 기한별 월 투자금을 본다', async ({ page }, info) => {
  await page.goto('/#fire')
  await page.getByRole('button', { name: '1억 모으기' }).click()
  await expect(page).toHaveURL(/#goal$/)
  await expect(answer(page)).toHaveText('2033년 3월')
  await expect(page.locator('.pensionTop')).toContainText('6년 3개월 뒤, 36세')
  await expect(page.locator('.pensionTop')).toContainText('세금 2,987,403원')
  await expect(page.locator('.pensionTop')).toContainText('2033년 5월')
  await expect(page.locator('.accountDiff')).toContainText('5년 2개월 만에')
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({
    path: 'docs/goal-' + info.project.name + '.png',
    fullPage: true,
  })
  const graph = page.getByRole('slider')
  await graph.focus()
  await page.keyboard.press('Home')
  await expect(graph).toHaveAttribute(
    'aria-valuetext',
    '30세 · 평가액 10,000,000원 · 넣은 돈 10,000,000원',
  )
  await page.locator('.accountNotes summary').click()
  await expect(page.locator('.accountNotes')).toContainText('KR-GOAL-2027.1')
  await edit(page)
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
  // Applying a deadline changes the deposit and shows the new answer.
  await page.getByRole('button', { name: '적용: 5년 안에' }).click()
  await expect(page.getByLabel('매월 투자')).toHaveValue('129')
  await expect(answer(page)).toBeInViewport()
  await expect(answer(page)).toHaveText('2031년 12월')
})

test('목표를 바꾸고 이미 모았거나 닿지 않는 경우를 본다', async ({ page }) => {
  await page.goto('/#goal')
  await edit(page)
  await page.getByLabel('목표 금액').fill('15000')
  await expect(page.locator('.pensionTop h2')).toHaveText(
    '1억 5,000만원이 모이는 때',
  )
  await expect(page.locator('.goalTable')).toContainText('1억 5,000만원 목표')
  await page.getByLabel('모아 둔 돈').fill('15000')
  await expect(answer(page)).toHaveText('이미 모았습니다')
  await page.getByLabel('모아 둔 돈').fill('1000')
  await page.getByLabel('매월 투자').fill('0')
  await page.getByLabel('연 수익률').fill('0')
  await expect(answer(page)).toHaveText('아직 닿지 않습니다')
  await expect(page.getByText('매달 389만원')).toBeVisible()
  await page.getByLabel('목표 금액').fill('1')
  await expect(page.getByRole('alert')).toContainText('목표 금액은')
  await page.getByRole('button', { name: '예시로 초기화' }).click()
  await expect(answer(page)).toHaveText('2033년 3월')
  await page.getByRole('button', { name: '계획 저장' }).click()
  await expect(page.locator('.keepBar')).toContainText('1억 모으기 1')
})

test('같은 조건을 경제적 자유로 가져간다', async ({ page }) => {
  await page.goto('/#goal')
  await edit(page)
  await page.getByLabel('지금 나이').fill('27')
  await page.getByLabel('매월 투자').fill('80')
  await page.getByRole('button', { name: '경제적 자유 달성일 보기' }).click()
  await expect(page).toHaveURL(/#fire$/)
  await expect(page.locator('.periodNotice')).toContainText('1억 모으기에서')
  await edit(page)
  await expect(page.getByLabel('지금 나이')).toHaveValue('27')
  await expect(page.getByLabel('매월 투자')).toHaveValue('80')
  await expect(page.getByLabel('모아 둔 투자금')).toHaveValue('1000')
  await expect(page.getByLabel('매달 쓸 돈')).toHaveValue('250')
})
