import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { us } from './us'

async function inspect(page: Page) {
  const audit = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze()
  expect(
    audit.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
  ).toEqual([])
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
}
async function edit(page: Page) {
  const label = page.getByLabel('일시납 원금', { exact: true })
  if (!(await label.isVisible()))
    await page.locator('.accountInputs summary').click()
  return label
}
test('별도 국내 ETF 가정에서만 매도·만기·공제·이전을 비교하고 미국 조건을 유지한다', async ({
  page,
}, info) => {
  await page.goto(us)
  const menu = page.getByRole('button', { name: '목표·세금', exact: true })
  await menu.click({ timeout: 3500 })
  await expect(menu).toHaveAttribute('aria-pressed', 'true')
  const tab = page.getByRole('button', {
    name: '일시납 계좌 비교',
    exact: true,
  })
  await tab.focus({ timeout: 3500 })
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#accounts$/)
  await expect(tab).toHaveAttribute('aria-pressed', 'true')
  const main = page.locator('#main')
  await expect(main).toContainText('국내 상장')
  await expect(main).not.toContainText(/VOO|QQQ/)
  await expect(main).toContainText('13,553,200원')
  await expect(main).toContainText('13,982,200원')
  await expect(main).toContainText('429,000원')
  await expect(main).toContainText('900,000원')
  await expect(main).toContainText('1,350,000원')
  await expect(main).toContainText('인출')
  await page.evaluate(() => {
    ;(document.activeElement as HTMLElement)?.blur()
    return document.fonts.ready
  })
  await page.screenshot({
    path: 'docs/accounts-' + info.project.name + '.png',
    fullPage: true,
  })
  await inspect(page)
  await edit(page)
  await page.getByLabel('비교 상품').selectOption('us')
  await expect(main).toContainText('직접 매수할 수 없습니다')
  await expect(main).not.toContainText('13,982,200원')
  await page
    .getByRole('button', { name: '투자 시뮬레이터', exact: true })
    .click()
  await expect(page.locator('.names')).toContainText('VOO')
  await expect(page.locator('.figure').first()).toContainText('116,975,216')
})

test('한도와 과표, 급여 미확인, 연금 이전 실패가 다른 계좌의 계산을 덮어쓰지 않는다', async ({
  page,
}) => {
  await page.goto('/#accounts')
  await expect(page.locator('.accountInputs')).toBeAttached({ timeout: 3500 })
  const cash = await edit(page)
  const main = page.locator('#main')
  await page.getByLabel('ISA 유형').selectOption('preferred')
  await expect(main).toContainText('14,180,200원')
  await page.getByLabel('ETF 매수 비중').fill('71')
  await expect(main).toContainText('70% 이하')
  await page.getByLabel('ETF 매수 비중').fill('70')
  await page.getByLabel('과표증분 방식').selectOption('custom')
  await page.getByLabel('과표증분 합계').fill('300')
  await expect(main).toContainText('462,000원')
  await page.getByLabel('과표증분 방식').selectOption('unknown')
  await expect(main).toContainText('과표증분이 필요')
  await expect(main).not.toContainText('14,180,200원')
  await page.getByLabel('과표증분 방식').selectOption('same')
  await page.getByLabel('총급여').fill('')
  await expect(main).not.toContainText('1,350,000원')
  await page.getByLabel('총급여').fill('5501')
  await expect(main).toContainText('1,080,000원')
  await page.getByLabel('연금 이전액').fill('1000')
  await page.getByLabel('만기 후 경과일').fill('60')
  await expect(main).toContainText('840,000원')
  await expect(main).toContainText('4,180,200원')
  await page.getByLabel('만기 후 경과일').fill('61')
  await expect(main).toContainText('60일 이내')
  await expect(main).not.toContainText('840,000원')
  await cash.fill('2001')
  await expect(main).toContainText('신규 ISA')
  await expect(main).toContainText('1,800만원')
  await cash.fill('')
  await expect(main).not.toContainText('14,180,200원')
  await expect(main.getByRole('alert')).toBeVisible()
  await page.getByRole('button', { name: '예시로 초기화' }).click()
  await expect(main).toContainText('13,982,200원')
  await page.getByLabel('비교 조건 확인').uncheck()
  await expect(main).toContainText('비교를 보류')
  await expect(main).not.toContainText('13,982,200원')
  await inspect(page)
})

test('원화 누적 손익, 전액 손실, 납입 제한과 계산 근거', async ({ page }) => {
  await page.goto('/#accounts')
  const main = page.locator('#main')
  await page
    .getByRole('button', { name: '계산 근거', exact: true })
    .click({ timeout: 3500 })
  await expect(page.locator('.accountNotes')).toContainText('KR-ETF-2027.1')
  await expect(page.locator('.accountTitle')).toContainText('2027년 세법')
  await expect(page.locator('.accountNotes')).toContainText('생산적금융 ISA')
  await expect(page.locator('.accountNotes a').first()).toBeVisible()
  await inspect(page)
  const deposit = await edit(page)
  await deposit.fill('300')
  await page.getByLabel('ETF 매수 비중').fill('100')
  await page.getByLabel('ETF 누적 수익률').fill('-100')
  await expect(main.locator('.accountBalance')).toHaveText('0원')
  await expect(main.locator('.cashTrack')).toHaveCount(0)
  await page.getByLabel('ETF 누적 수익률').fill('-100.01')
  await expect(main.getByRole('alert')).toContainText('수익률')
  await page.getByLabel('ETF 누적 수익률').fill('5.25')
  await expect(main.locator('.accountBalance')).toHaveText('3,157,500원')
  await page.getByLabel('투자 기간').fill('2')
  await expect(main).toContainText('3년 이상')
  await expect(main).toContainText('3,133,245원')
  await expect(main).not.toContainText('더 받')
  await expect(page.locator('.accountInputs')).toContainText(
    '입력값은 저장하지 않습니다',
  )
})

test('급여가 5,500만원보다 1원 많을 때 표시 금액과 국세 공제 구간이 일치한다', async ({
  page,
}) => {
  await page.goto('/#accounts')
  await edit(page)
  await page.getByLabel('총급여').fill('5500.0001')
  await expect(page.locator('.accountResults')).toContainText('55,000,001원', {
    timeout: 2000,
  })
  await expect(page.locator('.accountResults')).toContainText('720,000원')
})
