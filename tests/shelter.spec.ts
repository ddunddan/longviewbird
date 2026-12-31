import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { us } from './us'

const account = (page: Page) =>
  page.getByRole('combobox', { name: '계좌', exact: true })
async function audit(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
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

test('같은 조건을 일반계좌, ISA, 연금저축으로 바꿔 본다', async ({
  page,
}, info) => {
  await page.goto('/')
  await page.getByRole('button', { name: '많이 찾는 질문' }).click()
  await page.getByRole('button', { name: /나스닥100에 매달 50만원씩/ }).click()
  const flow = page.locator('.flow')
  await expect(page.locator('.figure')).toHaveText('87,943,215원')
  await expect(flow).toContainText('모두 팔면 받는 돈83,938,728원')
  await expect(flow).toContainText('배당소득세 15.4%, 4,004,487원 차감')
  for (const [id, name, amount, note] of [
    ['isa', 'ISA 일반형', '85,779,545원', '200만원 비과세 뒤 9.9%'],
    ['isaPlus', 'ISA 서민형', '85,977,545원', '400만원 비과세 뒤 9.9%'],
    ['pension', '연금저축', '83,773,890원', '720만~900만원은 별도'],
  ]) {
    await page.getByRole('button', { name: '투자 조건 바꾸기' }).first().click()
    await account(page).selectOption(id)
    await page.locator('dialog .primary').click()
    await expect(page.locator('.terms')).toContainText(name)
    await expect(flow).toContainText(amount)
    await expect(flow).toContainText(note)
    await expect(page.locator('.figure')).toHaveText('88,392,392원')
  }
  await expect(flow).toContainText('연금으로 받는 돈')
  const receipt = page.locator('.receipt')
  await receipt.locator('summary').click()
  await expect(receipt).toContainText('과세 대상88,392,392원')
  await expect(receipt).toContainText('연금소득세 · 5.5~4.4%4,618,502원')
  await expect(receipt).not.toContainText('양도')
  await page.evaluate(() => document.fonts.ready)
  await page.mouse.move(0, 0)
  await page.screenshot({
    path: 'docs/plan-account-' + info.project.name + '.png',
    fullPage: true,
  })
  await audit(page)
  // The account is kept with the saved plan.
  await page.locator('.save').click()
  await page.reload()
  await page.getByRole('button', { name: /저장한 조건/ }).click()
  await expect(page.locator('.savedItem')).toContainText('연금저축')
  await page.locator('.savedItem button').first().click()
  await expect(flow).toContainText('83,773,890원')
  await page.locator('footer').getByText('계산 기준').click()
  await expect(page.getByRole('dialog')).toContainText('KR-ACCOUNT-2027.1')
})

test('ISA 한도를 넘으면 맞는 월 적립금을 한 번에 넣는다', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '투자 조건 바꾸기' }).click()
  const dialog = page.getByRole('dialog')
  await account(page).selectOption('isa')
  await dialog.getByRole('button', { name: '20년', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('1억원까지')
  await expect(dialog.locator('.primary')).toBeDisabled()
  await audit(page)
  await dialog.getByRole('button', { name: '37만원으로 맞추기' }).click()
  await expect(dialog.getByLabel('월 적립금')).toHaveValue('37')
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  await dialog.locator('.primary').click()
  await expect(page.locator('.terms')).toContainText('매월 37만원')
})

test('미국 종목은 국내 상장 ETF로 바꾼 뒤 계좌를 고른다', async ({ page }) => {
  await page.goto(us)
  await page.locator('.edit').click()
  const dialog = page.getByRole('dialog')
  await expect(account(page).locator('option[value=isa]')).toBeDisabled()
  await dialog
    .getByRole('button', { name: '같은 지수의 국내 상장 ETF로 바꾸기' })
    .click()
  await expect(dialog.getByLabel('TIGER 미국S&P500 비중')).toHaveValue('60')
  await expect(dialog.getByLabel('TIGER 미국나스닥100 비중')).toHaveValue('40')
  await account(page).selectOption('isa')
  // A US ticker added afterwards says why it does not fit.
  await dialog.getByLabel('TIGER 미국S&P500 비중').fill('50')
  await dialog.locator('.add summary').click()
  await dialog.getByRole('button', { name: /AAPL/ }).click()
  await expect(dialog.getByRole('alert')).toContainText(
    'AAPL는 미국에 상장된 종목이라',
  )
  await dialog.getByRole('button', { name: 'AAPL 제거' }).click()
  await dialog.getByLabel('TIGER 미국S&P500 비중').fill('60')
  await dialog.locator('.primary').click()
  await expect(page.locator('.terms')).toContainText('ISA 일반형')
  await audit(page)
  await page.locator('footer').getByText('거래 원장').click()
  await expect(dialog).toContainText('TIGER 미국S&P500')
  await dialog.locator('.trade summary').first().click()
  await expect(dialog.locator('.trade').first()).not.toContainText('$')
})

test('처음 화면은 나스닥100과 S&P500 반반을 연금저축에 30년 넣는다', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.locator('.names')).toContainText('TIGER 미국나스닥100')
  await expect(page.locator('.names')).toContainText('TIGER 미국S&P500')
  await expect(page.locator('.plan')).toContainText('연금저축')
  await expect(page.locator('.plan')).toContainText('30년')
  await expect(page.locator('.plan')).toContainText('매월 50만원')
  await expect(page.locator('.flow')).toContainText(
    '연금으로 받는 돈761,845,527원',
  )
  // Thirty years of this is more than one ISA holds, so it offers what fits.
  await page.getByRole('button', { name: '투자 조건 바꾸기' }).click()
  await account(page).selectOption('isa')
  await page
    .getByRole('button', { name: '월 적립금 25만원으로 맞추기' })
    .click()
  await page.locator('dialog .primary').click()
  await expect(page.locator('.plan')).toContainText('ISA')
  await expect(page.locator('.flow')).toContainText('모두 팔면 받는 돈')
})

test('포트폴리오 비교는 어떤 종목으로 바꿨는지 알린다', async ({ page }) => {
  await page.goto('/')
  await page.locator('.planCompare').click()
  await expect(page.locator('.keepBar')).toContainText(
    'TIGER 미국나스닥100 대신 QQQ, TIGER 미국S&P500 대신 VOO로 비교합니다',
  )
  await expect(page.locator('.folioTop li').first()).toContainText('QQQ 50')
})
