import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('해마다 공제를 쓸 때와 한 번에 팔 때의 세금을 비교한다', async ({
  page,
}, info) => {
  await page.goto('/#fire')
  await page.getByRole('button', { name: '250만원 공제' }).click()
  await expect(page).toHaveURL(/#harvest$/)
  const answer = page.locator('.pensionMonthly')
  await expect(answer).toHaveText('4,664,868원 더 남습니다')
  await expect(page.getByText('7,500,000원어치')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({
    path: 'docs/harvest-' + info.project.name + '.png',
    fullPage: true,
  })
  if (!(await page.getByLabel('산 금액', { exact: true }).isVisible()))
    await page.locator('.accountInputs > summary').click()
  await page.locator('.pensionYears summary').click()
  await expect(page.locator('.pensionYears tbody tr')).toHaveCount(9)
  await page.locator('.accountNotes summary').click()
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
  // Costs above the saving are told as they are.
  await page.getByLabel('다시 사는 비용').fill('5')
  await expect(answer).toContainText('덜 남습니다')
  await page.getByLabel('산 금액', { exact: true }).fill('4000')
  await expect(page.getByText('지금은 산 금액보다')).toBeVisible()
  await page.getByLabel('산 금액', { exact: true }).fill('0')
  await expect(page.getByRole('alert')).toContainText('둘 다')
  await page.getByRole('button', { name: '예시로 초기화' }).click()
  await expect(answer).toHaveText('4,664,868원 더 남습니다')
  await page.getByRole('button', { name: '계획 저장' }).click()
  await expect(page.locator('.keepBar')).toContainText('250만원 공제 1')
})
