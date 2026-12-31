import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { readFile } from 'node:fs/promises'
import { us } from './us'

async function setup(page: Page) {
  await page.goto(us)
  await page.locator('.edit').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: '미래 가정' }).click()
  await dialog.getByRole('button', { name: '종목별 상세' }).press('Enter')
  return dialog
}

test('상세 가정에서 저장·재열기와 과거·일별 전환', async ({ page }, info) => {
  const dialog = await setup(page)
  await dialog.getByLabel('상세 투자 기간').fill('41')
  await expect(dialog.getByRole('alert')).toContainText('1~40년')
  await dialog.getByLabel('상세 투자 기간').fill('12')
  await dialog.getByLabel('시작 환율').fill('1250')
  await dialog.getByLabel('종료 환율').fill('0')
  await expect(dialog.locator('.primary')).toBeDisabled()
  await dialog.getByLabel('종료 환율').fill('1500')
  await dialog.getByLabel('VOO 연 가격수익률', { exact: true }).fill('4.5')
  await dialog.getByLabel('VOO 연 세전 배당률').fill('2')
  await dialog.getByLabel('QQQ 연 가격수익률', { exact: true }).fill('3')
  await dialog
    .getByRole('button', { name: 'QQQ 연 가격수익률 부호 전환' })
    .click()
  await dialog.getByLabel('QQQ 연 세전 배당률').fill('-1')
  await expect(dialog.getByRole('alert')).toContainText('QQQ')
  await dialog.getByLabel('QQQ 연 세전 배당률').fill('1.25')
  await dialog.getByRole('button', { name: '간편 가정' }).click()
  await expect(dialog.getByLabel(/연 가격수익률/)).toHaveValue('7')
  await dialog.getByRole('button', { name: '종목별 상세' }).click()
  await expect(
    dialog.getByLabel('QQQ 연 가격수익률', { exact: true }),
  ).toHaveValue('-3')
  await dialog
    .locator('.editor > .pair')
    .evaluate((el) => el.scrollIntoView({ block: 'start' }))
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({
    path: 'docs/future-settings-' + info.project.name + '.png',
  })
  const axe = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze()
  expect(axe.violations.map((v) => v.id)).toEqual([])
  expect(
    await dialog
      .locator('.editor')
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true)
  await dialog.locator('.primary').press('Enter')
  await expect(page.locator('.terms')).toContainText('12년')
  await expect(page.locator('.futureSummary')).toContainText('QQQ -3% / 1.25%')
  await expect(page.locator('.dataSources')).toContainText('1,250원 → 1,500원')
  await expect(page.locator('.flow')).toContainText('82,000,000원')
  await expect(page.locator('.flow')).toContainText('재투자 순배당')
  await expect(page.locator('main')).not.toContainText('배당 제외')
  await page.locator('.figure').click()
  await page.screenshot({
    path: 'docs/future-' + info.project.name + '.png',
    fullPage: true,
  })
  const before = await page.locator('.figure').innerText()
  await page.locator('.save').click()
  await page.reload()
  await page.getByRole('button', { name: /저장한 조건/ }).click()
  await expect(dialog).toContainText('미래 상세')
  await dialog.locator('.savedItem button').first().click()
  await expect(page.locator('.figure')).toHaveText(before)
  await expect(page.locator('.save')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('.modes').getByText('가상 과거 재현').click()
  await expect(page.locator('.periodNotice')).toContainText('10년')
  await page.locator('.modes').getByText('미래 가정').click()
  await expect(page.locator('.figure')).toHaveText(before)
  await page.locator('footer').getByText('거래 원장').click()
  const file = page.waitForEvent('download')
  await dialog.getByRole('button', { name: '전체 JSON' }).click()
  const payload = JSON.parse(await readFile(await (await file).path(), 'utf8'))
  expect(payload.plan.detail.rates.QQQ).toEqual({ price: -3, dividend: 1.25 })
  expect(payload.rows).toHaveLength(145)
  expect(payload.rows.at(-1).fx).toBe(1500)
  expect(payload.rows.at(-1).netDiv).toBeGreaterThan(0)
  await page.keyboard.press('Escape')
  await page.locator('.modes').getByText('일별 자료로 재현').click()
  await expect(page.locator('.focusNotice')).toContainText('12년보다 짧아')
  await expect(page.locator('.focusNotice')).toContainText(
    '미래의 가격·배당·환율 경로는 적용하지 않습니다',
  )
})

test('종목 변경과 환율만 변하는 1년, 잘못된 상세 저장값은 건너뛴다', async ({
  page,
}) => {
  const dialog = await setup(page)
  await dialog.getByLabel('QQQ 연 가격수익률', { exact: true }).fill('0')
  // Only the exchange rate should move the result.
  await dialog.getByLabel('QQQ 연 세전 배당률').fill('0')
  await dialog.getByRole('button', { name: 'VOO 제거' }).click()
  await expect(
    dialog.getByLabel('VOO 연 가격수익률', { exact: true }),
  ).toHaveCount(0)
  await dialog.getByRole('button', { name: '균등 배분' }).click()
  await dialog.locator('.add summary').click()
  await dialog.getByRole('button', { name: /SCHD/ }).click()
  await expect(dialog.getByLabel('SCHD 연 세전 배당률')).toHaveValue('3.5')
  await dialog.getByRole('button', { name: 'SCHD 제거' }).click()
  await dialog.getByLabel('월 적립금').fill('0')
  await dialog.getByLabel('상세 투자 기간').fill('1')
  await dialog.getByLabel('시작 환율').fill('1000')
  await dialog.getByLabel('종료 환율').fill('1440')
  await dialog.locator('.primary').click()
  await expect(page.locator('.figure')).toHaveText('14,400,000원')
  await page.locator('.receipt summary').click()
  await expect(page.locator('.receipt')).toContainText('환율 효과+4,400,000원')
  await page.locator('.save').click()
  await page.evaluate(() => {
    const key = 'longviewbird:demo:2'
    const [p] = JSON.parse(localStorage.getItem(key)!)
    localStorage.setItem(
      key,
      JSON.stringify([
        { ...p, detail: { ...p.detail, basis: 'total' } },
        { ...p, detail: null },
        p,
      ]),
    )
  })
  await page.reload()
  await page.getByRole('button', { name: /저장한 조건/ }).click()
  await expect(page.locator('.savedItem')).toHaveCount(1)
  await page.locator('.savedItem button').first().click()
  await expect(page.locator('.figure')).toHaveText('14,400,000원')
})
