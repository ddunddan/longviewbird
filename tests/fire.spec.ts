import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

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
async function edit(page: Page) {
  if (!(await page.getByLabel('지금 나이').isVisible()))
    await page.locator('.accountInputs > summary').click()
}
test.beforeEach(({ page }) =>
  page.clock.setFixedTime(new Date('2026-12-23T12:00:00')),
)

test('메뉴에서 열어 달성하는 달과 목표 자산, 달성한 뒤를 본다', async ({
  page,
}, info) => {
  await page.goto('/')
  await page.getByRole('button', { name: '목표·세금', exact: true }).click()
  await expect(page).toHaveURL(/#fire$/)
  await expect(page.locator('.pensionMonthly')).toHaveText('2044년 12월')
  await expect(page.locator('.pensionTop')).toContainText('18년 뒤, 48세')
  await expect(page.locator('.pensionFlow')).toContainText('718,451,591원')
  await expect(page.locator('.fireTotal')).toContainText('718,451,591원')
  await expect(page.locator('.accountDiff')).toContainText('100세에도 5.6억원')
  await expect(page.locator('.pensionCases > div')).toHaveCount(3)
  await page.evaluate(() => {
    ;(document.activeElement as HTMLElement)?.blur()
    return document.fonts.ready
  })
  await page.screenshot({
    path: 'docs/fire-' + info.project.name + '.png',
    fullPage: true,
  })
  const graph = page.getByRole('slider')
  await expect(graph).toHaveAttribute('aria-valuenow', '48')
  await graph.focus()
  await page.keyboard.press('Home')
  await expect(graph).toHaveAttribute(
    'aria-valuetext',
    /^30세 · 자산 30,000,000원 · 목표 자산/,
  )
  await page.keyboard.press('End')
  await expect(graph).toHaveAttribute(
    'aria-valuetext',
    /^100세 · 자산 [\d,]+원$/,
  )
  await page.locator('.accountNotes summary').click()
  await expect(page.locator('.accountNotes')).toContainText('KR-FIRE-2027.1')
  await expect(page.locator('.accountTitle')).toContainText('2027년 세법')
  await edit(page)
  await audit(page)
})

test('앞당기는 방법을 적용하면 조건과 달성일이 함께 바뀐다', async ({
  page,
}) => {
  await page.goto('/#fire')
  const ways = page.locator('.fireWays li')
  await expect(ways).toHaveCount(5)
  await expect(ways.nth(0)).toContainText('7개월 빨라집니다')
  await expect(ways.nth(3)).toContainText('매달 273만원')
  await ways.nth(3).getByRole('button').click()
  await expect(page.locator('.pensionMonthly')).toHaveText('2039년 12월')
  await expect(page.locator('.pensionMonthly')).toBeInViewport()
  await edit(page)
  await expect(page.getByLabel('매월 투자')).toHaveValue('273')
  await page.getByRole('button', { name: '예시로 초기화' }).click()
  await expect(page.locator('.pensionMonthly')).toHaveText('2044년 12월')
})

test('돈이 바닥나거나 닿지 않는 계획을 숨기지 않고 고칠 방법을 준다', async ({
  page,
}) => {
  await page.goto('/#fire')
  await edit(page)
  await page.getByLabel('이후 연 수익률').fill('2')
  await expect(page.locator('.pensionTop')).toContainText('바닥납니다')
  await expect(page.locator('.fireEmpty')).toBeVisible()
  await audit(page)
  await page.getByRole('button', { name: /100세까지 가는 인출률/ }).click()
  await expect(page.locator('.fireEmpty')).toHaveCount(0)
  await expect(page.locator('.accountDiff')).toContainText('100세에도')
  await page.getByLabel('모아 둔 투자금').fill('0')
  await page.getByLabel('매월 투자').fill('5')
  await page.getByLabel('매년 늘리기').fill('0')
  await expect(page.locator('.pensionMonthly')).toHaveText('아직 닿지 않습니다')
  await expect(page.locator('.fireWays')).toContainText('60세에 도달하려면')
  await audit(page)
  await page.getByLabel('모아 둔 투자금').fill('200000')
  await expect(page.locator('.pensionMonthly')).toHaveText('지금 바로')
  await expect(page.locator('.fireWays')).toHaveCount(0)
  await page.getByLabel('매달 쓸 돈').fill('')
  await expect(page.getByRole('alert')).toContainText('매달 쓸 돈')
  await audit(page)
})

test('미래 가정의 금액과 수익률을 달성일 계산으로 이어 간다', async ({
  page,
}) => {
  await page.goto('/')
  await page.locator('.modes').getByText('미래 가정').click()
  await page.getByRole('button', { name: '경제적 자유 달성일 보기' }).click()
  await expect(page).toHaveURL(/#fire$/)
  await expect(page.getByRole('status').first()).toContainText('수익률을 가져')
  await edit(page)
  await expect(page.getByLabel('모아 둔 투자금')).toHaveValue('1000')
  await expect(page.getByLabel('매월 투자')).toHaveValue('50')
})
