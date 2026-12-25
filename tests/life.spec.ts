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
const headline = (page: Page) => page.locator('.pensionMonthly')

test('예시 인생을 그래프와 타임라인으로 본다', async ({ page }, info) => {
  await page.goto('/#fire')
  await page.getByRole('button', { name: '인생 타임라인', exact: true }).click()
  await expect(page).toHaveURL(/#life$/)
  await expect(headline(page)).toHaveText('100세까지 이어집니다')
  await expect(page.locator('.pensionFlow')).toContainText('900,387,332원')
  const stops = page.locator('.lifeLine li')
  await expect(stops).toHaveCount(9)
  await expect(stops.nth(3)).toContainText('집 마련')
  await expect(stops.nth(3)).toContainText('투자금에서 1억원을 씁니다')
  await expect(stops.nth(3)).toContainText('60세 은퇴 자산 −2.8억원')
  await expect(page.locator('.pensionCases > div')).toHaveCount(3)
  await page.evaluate(() => {
    ;(document.activeElement as HTMLElement)?.blur()
    return document.fonts.ready
  })
  await page.screenshot({
    path: 'docs/life-' + info.project.name + '.png',
    fullPage: true,
  })
  const graph = page.getByRole('slider')
  await graph.focus()
  await page.keyboard.press('End')
  await expect(graph).toHaveAttribute(
    'aria-valuetext',
    /^100세 · 자산 722,985,398원 · 사건이 없다면 [\d,]+원$/,
  )
  await page.locator('.accountNotes summary').click()
  await expect(page.locator('.accountNotes')).toContainText('KR-LIFE-2026.1')
  await edit(page)
  await audit(page)
})

test('사건을 넣고 고치고 지우면 타임라인이 따라온다', async ({ page }) => {
  await page.goto('/#life')
  await edit(page)
  const stops = page.locator('.lifeLine li')
  await page.getByRole('button', { name: '집 마련 지우기' }).click()
  await expect(stops).toHaveCount(8)
  await page.getByLabel('인생 사건 추가').selectOption({ label: '상속·증여' })
  await page.getByLabel('상속·증여 나이').fill('45')
  await page.getByLabel('상속·증여 들어오는 돈').fill('12000')
  await expect(stops.filter({ hasText: '상속·증여' })).toContainText(
    '1억 2,000만원을 투자금에 넣습니다',
  )
  await page.getByLabel('상속·증여 종류').selectOption({ label: '투자 쉬기' })
  await expect(page.getByLabel('상속·증여 쉬는 기간')).toHaveValue('1')
  // Seven more fill the list, and the way to add one goes away.
  const more = page.getByLabel('인생 사건 추가')
  for (let i = 0; i < 7; i++) await more.selectOption({ label: '직접 쓰기' })
  await expect(more).toHaveCount(0)
  await audit(page)
  await page.getByRole('button', { name: '예시로 초기화' }).click()
  await expect(stops).toHaveCount(9)
})

test('모자라는 돈을 숨기지 않고 이어지는 경계를 적용한다', async ({ page }) => {
  await page.goto('/#life')
  await edit(page)
  await page.getByLabel('집 마련 쓰는 돈').fill('30000')
  await expect(page.locator('.fireEmpty')).toContainText('40세 집 마련에')
  await expect(headline(page)).toContainText('바닥납니다')
  await expect(page.locator('.lifeLine')).toContainText('돈이 바닥남')
  await audit(page)
  await page
    .locator('.fireWays li')
    .nth(1)
    .getByRole('button', { name: /매달/ })
    .click()
  await expect(headline(page)).toHaveText('100세까지 이어집니다')
  await expect(headline(page)).toBeInViewport()
  await page.getByLabel('집 마련 나이').fill('20')
  await expect(page.getByRole('alert')).toContainText('집 마련: 나이는')
  await audit(page)
})

test('경제적 자유 계획을 이어받고 메뉴를 옮겨도 남는다', async ({ page }) => {
  await page.goto('/#fire')
  await page
    .getByRole('button', { name: '인생 타임라인으로 이어 보기' })
    .click()
  await expect(page).toHaveURL(/#life$/)
  await expect(headline(page)).toHaveText('100세까지 이어집니다')
  await edit(page)
  await expect(page.getByLabel('은퇴 나이')).toHaveValue('48')
  await expect(page.locator('.lifeEvent')).toHaveCount(0)
  await page.getByLabel('인생 사건 추가').selectOption({ label: '자동차' })
  await page.getByRole('button', { name: '연금저축 적립' }).click()
  await page.getByRole('button', { name: '인생 타임라인', exact: true }).click()
  await expect(page.locator('.lifeLine')).toContainText('자동차')
})
