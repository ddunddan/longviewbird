import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

// A browser that has never opened the site.
test.use({ storageState: { cookies: [], origins: [] } })
const guide = (page: Page) =>
  page.getByRole('dialog', { name: '무엇이 궁금하세요?' })

test('처음 온 사람에게 한 번만 질문을 띄운다', async ({ page }, info) => {
  await page.goto('/')
  await expect(guide(page)).toBeVisible()
  await expect(guide(page).locator('li')).toHaveCount(7)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: 'docs/welcome-' + info.project.name + '.png' })
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze()
  expect(result.violations.map((v) => v.id)).toEqual([])
  await page.keyboard.press('Escape')
  await expect(guide(page)).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.figure')).toBeVisible()
  await expect(guide(page)).toHaveCount(0)
  // It can be opened again, also from the beta notice.
  await page.getByRole('button', { name: '많이 찾는 질문' }).click()
  await page.getByRole('button', { name: '바로 둘러보기' }).click()
  await expect(guide(page)).toHaveCount(0)
  await page.getByRole('button', { name: /공개 베타 안내/ }).click()
  await page.getByRole('button', { name: '많이 찾는 질문부터 보기' }).click()
  await expect(guide(page)).toBeVisible()
})

for (const [question, hash, check] of [
  ['나스닥100에 매달 50만원씩', '', '10년'],
  ['QQQ, VOO, SCHD', '#portfolio', 'VOO 40 · QQQ 30 · SCHD 30'],
  ['1억 모으기, 몇 년', '#goal', '1억원이 모이는 때'],
  ['월 배당 100만원, 얼마가', '#dividend', '매달 100만원을 배당으로'],
  ['경제적 자유, 얼마가', '#fire', '경제적 자유 달성일'],
  ['연금저축, ISA, 일반계좌에', '#split', '계좌 나눠 담기'],
  ['양도세 250만원 공제', '#harvest', '250만원 공제 쓰기'],
]) {
  test(`${question} 질문은 채워진 화면을 연다`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('/')
    await guide(page).getByRole('button', { name: question }).click()
    await expect(guide(page)).toHaveCount(0)
    expect(new URL(page.url()).hash).toBe(hash)
    await expect(page.locator('main')).toContainText(check)
    if (!hash) {
      await expect(page.locator('main')).toContainText(
        'TIGER 미국나스닥100 100%',
      )
      await expect(page.locator('main')).toContainText('매월 50만원')
      await expect(page.locator('main')).toContainText('연 7% 가정')
    }
    expect(errors).toEqual([])
  })
}

test('공유받은 화면이나 저장한 조건이 있으면 띄우지 않는다', async ({
  page,
}) => {
  await page.goto('/#fire')
  await expect(page.locator('.pensionMonthly')).toBeVisible()
  await expect(guide(page)).toHaveCount(0)
  await page.evaluate(() => localStorage.setItem('longview:demo:2', '[]'))
  await page.goto('/')
  await page.reload()
  await expect(page.locator('.figure')).toBeVisible()
  await expect(guide(page)).toHaveCount(0)
})
