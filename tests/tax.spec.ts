import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import AxeBuilder from '@axe-core/playwright'

async function confirm(page: Page) {
  const questions = page.locator('.taxChecks select')
  await expect(questions).toHaveCount(5)
  for (const input of await questions.all()) await input.selectOption('yes')
}
test('월별 조건 확인과 저장 복원, 추정 불가에도 세전 경로 유지', async ({
  page,
}) => {
  await page.goto('/')
  const receipt = page.locator('.receipt')
  await receipt.locator('summary').click()
  const gross = receipt.getByText('세전 평가액', { exact: false }).first()
  await expect(gross).toBeVisible()
  const before = await gross.textContent()
  await page.locator('.edit').click()
  await page.getByLabel('세후 수령액 추정').selectOption('checked')
  await page.locator('.primary').click()
  await expect(page.locator('.unavailable')).toContainText('거주 요건')
  await receipt.locator('summary').click()
  await expect(gross).toHaveText(before!)
  await expect(receipt).not.toContainText('과세표준')
  await page.locator('.edit').click()
  await confirm(page)
  await page.locator('.taxChecks select').nth(3).selectOption('no')
  await page.locator('.primary').click()
  await expect(page.locator('.unavailable')).toContainText('다른 금융소득')
  await page.locator('.save').click()
  await page.reload()
  await page.getByRole('button', { name: /저장한 조건/ }).click()
  await page.locator('.savedItem button').first().click()
  await expect(page.locator('.unavailable')).toContainText('다른 금융소득')
  await page.locator('.edit').click()
  await confirm(page)
  await page.locator('.primary').click()
  await expect(receipt.locator('strong')).toContainText('108,547,241원')
})
test('일별 가상 조건에서만 청산 추정, 예시 파일 재입력은 미지원', async ({
  page,
}, info) => {
  await page.goto('/#daily')
  await expect(page.locator('.unavailable')).toContainText('세후 가정')
  const amount = await page.locator('.figure').textContent()
  await page.getByRole('button', { name: '일별 투자 조건 변경' }).click()
  await page.getByLabel('세후 수령액 추정').selectOption('checked')
  await confirm(page)
  const audit = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze()
  expect(audit.violations.map((v) => v.id)).toEqual([])
  await page.locator('.primary').click()
  await expect(page.locator('.daily .flow')).toContainText('예상 양도세')
  await expect(page.locator('.figure')).toHaveText(amount!)
  const summary = page.locator('.dailyTax')
  await expect(summary).toContainText('세전 평가액')
  await expect(summary).toContainText('KR-US-2026.2')
  await expect(summary).toContainText('예상 수령액')
  await expect(summary).toContainText('취득원가')
  await page.evaluate(() => document.fonts.ready)
  await summary.screenshot({
    path: 'docs/daily-tax-' + info.project.name + '.png',
  })
  const taxFile = page.waitForEvent('download')
  await page.getByRole('button', { name: '정산 JSON' }).click()
  const data = JSON.parse(await readFile(await (await taxFile).path(), 'utf8'))
  expect(JSON.stringify(data)).not.toMatch(
    /longviewbird-synthetic-v1|SIM-1|QUOTE_KEY|\/api\/v1\/quotes/,
  )
  expect(data.assessment.issue).toBeNull()
  expect(data.end.takeHome).toBeGreaterThan(0)
  expect(data.end.grossValue).toBeGreaterThan(data.end.value)
  expect(data.end.takeHome).toBeCloseTo(data.end.value - data.end.capitalTax, 5)
  await page.getByRole('button', { name: '자료 안내' }).click()
  const wait = page.waitForEvent('download')
  await page.getByRole('button', { name: '일별 JSON 예시 받기' }).click()
  const source = JSON.parse(await readFile(await (await wait).path(), 'utf8'))
  expect(JSON.stringify(source)).not.toMatch(
    /longviewbird-synthetic-v1|SIM-1|QUOTE_KEY|\/api\/v1\/quotes/,
  )
  await page.keyboard.press('Escape')
  await page
    .locator('input[type=file]')
    .setInputFiles({
      name: 'copy.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify({
          ...source,
          eligible: true,
          example: true,
          tax: 'standard',
        }),
      ),
    })
  await expect(page.locator('.unavailable')).toContainText('세금 분류')
  await expect(summary).not.toContainText('예상 수령액')
  await expect(summary).toContainText('세전 평가액')
  await expect(summary).not.toContainText('과세표준')
  await expect(page.getByRole('button', { name: '정산 JSON' })).toHaveCount(0)
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
})
