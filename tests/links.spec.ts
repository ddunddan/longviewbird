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
  const inputs = page.locator('.accountInputs')
  if (!(await inputs.evaluate((e: HTMLDetailsElement) => e.open)))
    await inputs.locator('> summary').click()
}
const notice = (page: Page) => page.locator('.periodNotice')

test('포트폴리오 수익률만 은퇴 계획으로 옮기고 나이와 금액은 둔다', async ({
  page,
}) => {
  await page.goto('/#fire')
  await edit(page)
  await page.getByLabel('매월 투자').fill('222')
  await page.getByRole('button', { name: '계획 저장', exact: true }).click()
  await page
    .getByRole('button', { name: '투자 시뮬레이터', exact: true })
    .click()
  await page.locator('.planCompare').click()
  const rates = page.locator('.folioRates li')
  await expect(rates).toHaveCount(3)
  const shown = (await rates.nth(1).locator('b').textContent())!
  const rate = shown.match(/[\d.]+/)![0]
  await audit(page)
  await page.getByRole('button', { name: '포트폴리오 B: 경제적 자유' }).click()
  await expect(page).toHaveURL(/#fire$/)
  await expect(notice(page)).toContainText(`5%에서 ${rate}%로`)
  await expect(page.locator('.keepBar')).toContainText('바뀐 내용이 있습니다')
  await edit(page)
  await expect(page.getByLabel('연 수익률', { exact: true })).toHaveValue(rate)
  await expect(page.getByLabel('매월 투자')).toHaveValue('222')
  await page.goBack()
  await page
    .getByRole('button', { name: '포트폴리오 B: 인생 타임라인' })
    .click()
  await expect(page).toHaveURL(/#life$/)
  await expect(notice(page)).toContainText('포트폴리오 B')
  await edit(page)
  await expect(page.locator('.lifeEvent')).toHaveCount(5)
  await page.getByRole('button', { name: '예시로 초기화' }).click()
  await expect(notice(page)).toHaveCount(0)
})

test('연금저축을 타임라인에 한 번만 넣고, 받는 기간이 끝나는 때를 보여준다', async ({
  page,
}) => {
  await page.goto('/#pension')
  const join = page.getByRole('button', { name: '인생 타임라인에 넣기' })
  await join.click()
  await expect(page).toHaveURL(/#life$/)
  await expect(notice(page)).toContainText('60세부터 20년 동안')
  const line = page.locator('.lifeLine')
  await expect(line).toContainText('연금저축 끝')
  await expect(line).toContainText('20년 동안 매달 187만원을 받아')
  await edit(page)
  await expect(page.locator('.lifeEvent')).toHaveCount(6)
  await audit(page)
  await page.getByRole('button', { name: '연금저축 적립' }).click()
  await edit(page)
  await page.getByLabel('받는 기간').fill('25')
  await join.click()
  await expect(line).toContainText('25년 동안 매달')
  await edit(page)
  await expect(page.locator('.lifeEvent')).toHaveCount(6)
  await page.getByLabel('연금저축 받는 기간').fill('')
  await expect(page.getByRole('alert')).toContainText('받는 기간은 1~100년')
  await page.getByLabel('연금저축 종류').selectOption({ label: '목돈 넣기' })
  await expect(page.getByLabel('연금저축 들어오는 돈')).toHaveValue('1000')
  await expect(page.getByLabel('연금저축 받는 기간')).toHaveCount(0)
})
