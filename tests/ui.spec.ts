import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { us } from './us'
// These two are about the site as it opens.
const asOpened = /^(첫 화면|이전 주소의)/
test.beforeEach(async ({ page }, info) => {
  await page.goto(asOpened.test(info.title) ? '/' : us)
  await page.locator('.figure').waitFor()
  await page.evaluate(() => document.fonts.ready)
})
test('첫 화면, 하락 분석, 접근성', async ({ page }, info) => {
  const capture = async (screen: string) => {
    await page.screenshot({
      path: 'docs/' + screen + '-' + info.project.name + '.png',
    })
    const audit = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze()
    expect
      .soft(audit.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]))
      .toEqual([])
  }
  // Without scrolling the whole line is visible; its dates may be cut off.
  await expect(page.getByRole('slider')).toBeInViewport({ ratio: 0.8 })
  await capture('home')
  await page.locator('.edit').click()
  await capture('settings')
  await page.keyboard.press('Escape')
  await expect(page.locator('.edit')).toBeFocused()
  await page.getByRole('button', { name: '하락 분석' }).click()
  await expect(page.locator('tbody tr').first()).toBeVisible()
  await capture('risk')
  await expect(page.locator('.riskReportHeading')).toContainText('가상 주가')
  await page.locator('.riskReport').screenshot({
    path: 'docs/risk-summary-' + info.project.name + '.png',
  })
})
test('비중 오류, 취소, 적용, 브라우저 저장 및 복원', async ({ page }) => {
  const figure = page.locator('.figure')
  const start = await figure.textContent()
  await page.locator('.save').click()
  await page.locator('.edit').click()
  await page.getByLabel('VOO 비중').fill('25')
  await expect(page.locator('.primary')).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(figure).toHaveText(start!)
  await page.locator('.edit').click()
  await page.locator('.add summary').click()
  await page.getByLabel('종목 검색').fill('애플')
  await page.getByRole('button', { name: /AAPL/ }).click()
  await page.getByText('균등 배분').click()
  await page.locator('.primary').click()
  await expect(figure).not.toHaveText(start!)
  await page.reload()
  await page.getByRole('button', { name: /저장한 조건/ }).click()
  await page.locator('.savedItem button').first().click()
  await expect(figure).toHaveText(start!)
  await page.locator('.save').click()
  await page.getByRole('button', { name: /저장한 조건/ }).click()
  await expect(page.locator('.saved')).toContainText('저장한 조건이 없습니다')
})
test('비중 합계가 100%를 넘지 않게 입력을 제한한다', async ({ page }) => {
  await page.locator('.edit').click()
  const voo = page.getByLabel('VOO 비중')
  await voo.fill('1000')
  await expect(voo).toHaveValue('60')
  await expect(page.locator('.total b')).toHaveText('합계 100%')
  await expect(page.locator('.capNote')).toContainText('VOO 비중을 60%로')
  await page.getByLabel('QQQ 비중').fill('10')
  await voo.fill('')
  await voo.pressSequentially('1000')
  await expect(voo).toHaveValue('90')
  await expect(page.locator('.total b')).toHaveText('합계 100%')
  await expect(page.locator('.primary')).toBeEnabled()
  await page.getByLabel('QQQ 비중').fill('5')
  await expect(page.locator('.capNote')).toBeEmpty()
  await expect(page.locator('.primary')).toBeDisabled()
})
test('월별 탐색 및 통화와 기간 전환', async ({ page }) => {
  await page.getByText('달러', { exact: true }).click()
  await expect(page.locator('.figure')).toContainText('$')
  await page.getByRole('button', { name: '1년 뒤' }).click()
  const graph = page.getByRole('slider')
  await graph.focus()
  await page.keyboard.press('Home')
  await expect(graph).toHaveAttribute('aria-valuetext', /2015.12/)
  await page.keyboard.press('ArrowRight')
  await expect(graph).toHaveAttribute('aria-valuetext', /2016.01/)
  await page.keyboard.press('End')
  await expect(graph).toHaveAttribute('aria-valuenow', '12')
  await page.getByText('월별 내역').click()
  await expect(page.locator('dialog tbody tr')).toHaveCount(121)
})
test('미래 가정 0% · 1년간 매월 50만원, 초기 1000만원', async ({ page }) => {
  await page.locator('.edit').click()
  await page
    .locator('dialog')
    .getByRole('button', { name: '미래 가정' })
    .click()
  await page.locator('dialog').getByText('1년', { exact: true }).click()
  await page.getByLabel(/연 가격수익률/).fill('0')
  await page.locator('.primary').click()
  await expect(page.locator('.figure')).toHaveText('16,135,056원')
  await expect(page.locator('.receipt strong')).toContainText('16,135,056원')
})

test('세후 내역·원장 접근성, 월 선택과 내보낸 원장 대조', async ({
  page,
}, info) => {
  const report = page.locator('.receipt')
  const audit = async () => {
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze()
    expect
      .soft(result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]))
      .toEqual([])
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true)
  }
  await report.locator('summary').click()
  await expect(report).toContainText('재투자 순배당6,166,238원')
  await expect(report).toContainText('미국 배당 원천세1,088,160원')
  await expect(report).toContainText('취득원가76,166,238원')
  await expect(report).toContainText('예상 양도세 합계8,427,975원')
  await expect(report).toContainText('환율 효과+7,624,808원')
  await expect(report).toContainText('+8.78%')
  await report.screenshot({
    path: 'docs/settlement-' + info.project.name + '.png',
  })
  await audit()
  await report.getByRole('button', { name: '거래 원장' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('.trade')).toHaveCount(4)
  await dialog.locator('.trade summary').first().click()
  await expect(
    dialog.getByText('배당 대상 수량', { exact: false }).first(),
  ).toBeVisible()
  await audit()
  await dialog.getByLabel('거래 월').selectOption('0')
  await expect(dialog.locator('.trade')).toHaveCount(2)
  await expect(dialog.locator('.trade').first()).toContainText('6,000,000원')
  const download = page.waitForEvent('download')
  await dialog.getByRole('button', { name: '전체 JSON' }).click()
  const { readFile } = await import('node:fs/promises')
  const exported = await download
  expect(exported.suggestedFilename()).toBe('longviewbird-simulation.json')
  const data = JSON.parse(await readFile(await exported.path(), 'utf-8'))
  expect(JSON.stringify(data)).not.toMatch(
    /longviewbird-synthetic-v1|SIM-1|QUOTE_KEY|\/api\/v1\/quotes/,
  )
  expect(data.policy.version).toEqual('KR-US-2027.1')
  expect(data.input.frames.at(-1).date).toEqual('2025-12-31')
  expect(data.ledger).toHaveLength(482)
  expect(data.rows).toHaveLength(121)
  const end = data.rows.at(-1)
  const sum = data.ledger.reduce(
    (n: number, e: { amount: string }) => n + Number(e.amount),
    0,
  )
  expect(sum).toBeCloseTo(end.cost, 5)
  expect(end.value - end.capitalTax).toBeCloseTo(end.takeHome, 5)
  await page.keyboard.press('Escape')
  await expect(report.locator('strong')).toContainText(
    Math.round(end.takeHome).toLocaleString('ko-KR') + '원',
  )
  await expect(page.locator('.figure')).toHaveText(
    Math.round(end.value).toLocaleString('ko-KR') + '원',
  )
})

test('미래 일시금 1천만원, 1년 50%의 공제와 추정 제외', async ({ page }) => {
  await page.locator('.edit').click()
  await page
    .locator('dialog')
    .getByRole('button', { name: '미래 가정' })
    .click()
  await page.locator('dialog').getByText('1년', { exact: true }).click()
  await page.getByLabel(/연 가격수익률/).fill('50')
  await page.getByLabel(/월 적립금/).fill('0')
  await page.locator('.primary').click()
  const report = page.locator('.receipt')
  await report.locator('summary').click()
  await expect(page.locator('.figure')).toHaveText('15,158,963원')
  await expect(report).toContainText('과세표준2,526,006원')
  await expect(report).toContainText('예상 양도세 합계555,721원')
  await expect(report.locator('strong')).toHaveText('14,603,242원')
  await page.locator('.edit').click()
  await page.getByLabel(/세후 수령액 추정/).selectOption('excluded')
  await page.locator('.primary').click()
  await expect(report.locator('strong')).toHaveText('추정 제외')
  await expect(page.locator('.figure')).toHaveText('15,158,963원')
  await report.locator('summary').click()
  await expect(report).not.toContainText('과세표준')
})

test('고액 납입으로 금융소득 기준을 넘으면 최종 세후액을 감춘다', async ({
  page,
}) => {
  await page.locator('.edit').click()
  await page.getByLabel(/월 적립금/).fill('100000')
  await page.locator('.primary').click()
  await expect(page.locator('.receipt strong')).toHaveText('추정 제외')
  await page.locator('.receipt summary').click()
  await expect(page.getByRole('status')).toContainText('종합과세')
  await expect(page.locator('.report')).not.toContainText('세후 순손익')
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
})

test('기존 조건에서 가상 세율을 가져오지 않고 원본 저장값은 유지한다', async ({
  page,
}) => {
  const legacy = [
    {
      holdings: [{ id: 'AAPL', weight: 100 }],
      initial: 1000,
      monthly: 0,
      years: 1,
      fixed: true,
      future: true,
      rate: 50,
      levy: 100,
    },
  ]
  await page.evaluate(
    (raw) => localStorage.setItem('longview:demo:1', raw),
    JSON.stringify(legacy),
  )
  await page.reload()
  await page.getByRole('button', { name: /저장한 조건/ }).click()
  await page.locator('.savedItem button').first().click()
  await expect(page.locator('.receipt strong')).toHaveText('14,511,572원')
  await expect(page.locator('.save')).toHaveAttribute('aria-pressed', 'true')
  expect(
    await page.evaluate(() => localStorage.getItem('longview:demo:1')),
  ).toBe(JSON.stringify(legacy))
})

test('첫 납입 전 빈 원장, 고정환율 효과 0원, 계산 근거 확인', async ({
  page,
}) => {
  await page.locator('.edit').click()
  await page.getByLabel(/초기 투자금/).fill('0')
  await page.getByRole('combobox', { name: '환율' }).selectOption('1')
  await page.locator('.primary').click()
  const receipt = page.locator('.receipt')
  await receipt.locator('summary').click()
  await expect(receipt).toContainText('환율 효과0원')
  await receipt.getByRole('button', { name: '계산 기준과 출처' }).click()
  await expect(page.getByRole('dialog')).toContainText('KR-US-2027.1')
  await expect(page.getByRole('dialog').getByRole('link')).toHaveCount(3)
  await page.keyboard.press('Escape')
  await receipt.getByRole('button', { name: '거래 원장' }).click()
  await page.getByLabel('거래 월').selectOption('0')
  await expect(page.getByRole('dialog')).toContainText(
    '이달에는 거래가 없습니다.',
  )
})

test('이전 주소의 저장 조건을 복원하고 삭제 후 다시 불러오지 않는다', async ({
  page,
}) => {
  await page.locator('.save').click()
  await page.evaluate(() => {
    const key = 'longviewbird:demo:2'
    const original = localStorage.getItem(key)!
    localStorage.setItem('longview:demo:2', original)
    localStorage.removeItem(key)
  })
  await page.reload()
  await expect(page.locator('.save')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('.save').click()
  await page.reload()
  await expect(page.locator('.save')).toHaveAttribute('aria-pressed', 'false')
  expect(
    await page.evaluate(() => localStorage.getItem('longview:demo:2')),
  ).toBeNull()
})
