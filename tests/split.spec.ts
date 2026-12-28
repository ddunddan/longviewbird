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
  if (!(await page.getByLabel('넣는 기간').isVisible()))
    await page.locator('.accountInputs > summary').click()
}

test('같은 월 투자금을 세 계좌에 나눈 결과를 세금까지 비교한다', async ({
  page,
}, info) => {
  await page.goto('/#fire')
  await page.getByRole('button', { name: '계좌 나눠 담기' }).click()
  await expect(page).toHaveURL(/#split$/)
  const top = page.locator('.folioTop')
  await expect(top.locator('li')).toHaveCount(3)
  await expect(top.locator('li').first()).toContainText('715,743,207원')
  await expect(top.locator('.pensionGap')).toContainText('C가 A보다')
  await expect(page.getByText('17년째에 한도 1억원이 차서')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({
    path: 'docs/split-' + info.project.name + '.png',
    fullPage: true,
  })
  await page.locator('.accountNotes summary').click()
  await edit(page)
  await audit(page)
})

test('금액과 ISA 방법을 바꾸면 결과와 안내가 따라 바뀐다', async ({ page }) => {
  await page.goto('/#split')
  const top = page.locator('.folioTop')
  await page.getByRole('button', { name: '금액 바꾸기: C' }).click()
  const tab = page.getByRole('group', { name: '고칠 방법' })
  await expect(
    tab.getByRole('button', { name: 'C', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
  await page.getByLabel('C ISA', { exact: true }).fill('60')
  await expect(page.locator('.accountFields [role=alert]')).toContainText(
    '110만원',
  )
  // The other two stay on screen while one is being typed.
  await expect(top.locator('li')).toHaveCount(2)
  await page.getByLabel('C ISA', { exact: true }).fill('30')
  await expect(page.locator('.accountFields')).toContainText(
    '나머지 20만원은 일반계좌에',
  )
  await page.getByLabel('C ISA 3년이 지나면').selectOption('pension')
  await expect(top.locator('li').last()).toContainText('3년마다 연금으로')
  await expect(page.getByText('C는 ISA에서 연금저축으로')).toBeVisible()
  await page.getByLabel('연금을 나눠 받는 기간').fill('15')
  const warning = page.locator('.pensionOver')
  // Even 40 years stay above the limit with the ISA money inside.
  await expect(warning).toContainText('B, C는')
  await expect(warning.getByRole('button')).toHaveCount(0)
  await page.getByLabel('C ISA 3년이 지나면').selectOption('renew')
  await warning.getByRole('button').click()
  await expect(warning).toHaveCount(0)
  await page.getByLabel('넣는 기간').fill('10')
  await expect(page.getByRole('status').last()).toContainText(
    '연금저축은 55세부터',
  )
  await audit(page)
  await page.getByRole('button', { name: 'C 빼기' }).click()
  await expect(top.locator('li')).toHaveCount(2)
  await page.getByRole('button', { name: '예시로 초기화' }).click()
  await expect(top.locator('li')).toHaveCount(3)
})

test('나눈 방법을 저장하고 인생 타임라인으로 이어 본다', async ({ page }) => {
  await page.goto('/#split')
  await page.getByRole('button', { name: '계획 저장' }).click()
  await expect(page.locator('.keepBar')).toContainText('계좌 나눠 담기 1')
  await page.reload()
  await page.getByRole('button', { name: /저장한 조건/ }).click()
  await page
    .getByRole('button', { name: /계좌 나눠 담기 1/ })
    .first()
    .click()
  await expect(page).toHaveURL(/#split$/)
  await page.getByRole('button', { name: 'B로 이어 보기' }).click()
  await expect(page).toHaveURL(/#life$/)
  await expect(page.locator('.periodNotice')).toContainText(
    '계좌 나눠 담기 B를 가져왔습니다. 월 투자는 연금저축으로 가는 돈을 뺀 50만원입니다.',
  )
  await expect(page.locator('.pensionMonthly')).toBeVisible()
})
