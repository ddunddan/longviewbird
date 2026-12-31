import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { us } from './us'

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
const press = async (page: Page, locator: ReturnType<Page['locator']>) => {
  await locator.focus()
  await page.keyboard.press('Enter')
}

// Synthetic daily series labelled VOO and QQQ, four years long. Not market data.
function personal() {
  const instruments: Record<string, unknown> = {}
  for (const [k, id] of ['VOO', 'QQQ'].entries()) {
    const prices: Record<string, string> = {}
    let i = 0
    for (
      let t = Date.UTC(2021, 0, 4);
      t <= Date.UTC(2024, 11, 31);
      t += 86400000
    ) {
      const d = new Date(t)
      if ([0, 6].includes(d.getUTCDay())) continue
      prices[d.toISOString().slice(0, 10)] = (
        100 +
        k * 50 +
        i++ * 0.02
      ).toFixed(2)
    }
    instruments[id] = { prices, adjusted: prices, splits: {}, dividends: [] }
  }
  return {
    source: '검산 전용 가상 종목',
    version: 1,
    asOf: '2024-12-31',
    instruments,
  }
}

test('키보드로 계산 방식을 고르고 입력부터 정산표까지 확인한다', async ({
  page,
}, info) => {
  await page.goto(us)
  await page.locator('.figure').waitFor()
  const modes = page.getByRole('group', { name: '계산 방식' })
  const flow = page.getByRole('group', {
    name: /원금, 평가액, 매도 후 수령액/,
  })
  const sources = page.locator('.dataSources')

  // Default: the same numbers the settlement test checks, now in one row.
  await expect(flow).toContainText('70,000,000원')
  await expect(flow).toContainText('116,975,216원')
  await expect(flow).toContainText('108,547,241원')
  await expect(flow).toContainText('예상 양도세 8,427,975원 차감')
  await expect(sources).toContainText('주가·배당가상 월별 경로')
  await expect(sources).toContainText('환율가상 월별 환율')
  await expect(
    modes.getByRole('button', { name: /가상 과거 재현/ }),
  ).toHaveAttribute('aria-pressed', 'true')
  await audit(page)

  // Future mode keeps the holdings and amounts.
  await press(page, modes.getByRole('button', { name: /미래 가정/ }))
  await expect(page.locator('.plan .terms')).toContainText('연 7% 가정')
  await expect(page.locator('.plan .names')).toContainText('VOO 60%')
  await expect(flow).toContainText('70,000,000원')
  await expect(flow).toContainText('재투자 순배당')
  await expect(sources).toContainText('가격연 7% 직접 가정 · 배당 재투자')

  // Enter conditions with the keyboard; each problem names the fix.
  await press(page, page.locator('.edit'))
  const dialog = page.locator('dialog')
  await expect(
    dialog.getByRole('button', { name: '미래 가정' }),
  ).toHaveAttribute('aria-pressed', 'true')
  const alert = dialog.getByRole('alert')
  await dialog.getByLabel('VOO 비중').fill('50')
  await expect(alert).toHaveText(
    '비중 합계가 90%입니다. 10%를 더 배분하거나 ‘균등 배분’을 눌러 주세요.',
  )
  await dialog.getByLabel('VOO 비중').fill('')
  await expect(alert).toHaveText(
    'VOO 비중이 비어 있습니다. 숫자를 넣거나 종목을 빼 주세요.',
  )
  await dialog.getByLabel('VOO 비중').fill('60')
  await dialog.getByLabel('초기 투자금').fill('0')
  await dialog.getByLabel('월 적립금').fill('0')
  await expect(alert).toContainText('모두 0원입니다')
  await dialog.getByLabel('초기 투자금').fill('1000')
  await dialog.getByLabel('월 적립금').fill('50')
  await dialog.getByLabel(/연 가격수익률/).fill('80')
  await expect(alert).toHaveText(
    '연 가격수익률은 −50~50% 사이로 입력해 주세요.',
  )
  await dialog.getByLabel(/연 가격수익률/).fill('0')
  await press(page, dialog.getByText('1년', { exact: true }))
  await expect(alert).toHaveCount(0)
  await press(page, dialog.locator('.primary'))
  await expect(dialog).toHaveCount(0)

  await expect(page.locator('.figure')).toHaveText('16,135,056원')
  await expect(flow).toContainText('16,135,056원')
  await expect(flow).toContainText('예상 양도세 0원 차감')

  // The settlement opens from the keyboard and agrees with the flow.
  const receipt = page.locator('.receipt')
  await press(page, receipt.locator('summary'))
  await expect(receipt).toContainText('예상 수령액16,135,056원')
  await expect(receipt).toContainText('계좌 평가액16,135,056원')
  await page.screenshot({
    path: 'docs/flow-' + info.project.name + '.png',
    fullPage: true,
  })

  // An estimate that cannot be made says why and how to get one.
  await press(page, page.locator('.edit'))
  await dialog.getByRole('combobox').last().selectOption('excluded')
  await press(page, dialog.locator('.primary'))
  const unavailable = flow.locator('.unavailable')
  await expect(unavailable).toContainText('계산 안 함')
  await expect(unavailable).toContainText('세후 추정을 끈 조건입니다.')
  await expect(unavailable).toContainText('기본 가정을 고르면 계산합니다')
  await press(page, unavailable.getByRole('button', { name: '조건 수정' }))
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await audit(page)
})

test('같은 조건을 일별 자료로 넘기고 바꾼 내용을 알린다', async ({ page }) => {
  await page.goto(us)
  await page.locator('.figure').waitFor()
  await page
    .getByRole('group', { name: '계산 방식' })
    .getByRole('button', { name: /일별 자료로 재현/ })
    .click()
  await expect(page).toHaveURL(/#daily$/)
  const notice = page.locator('.focusNotice')
  // Example data has no VOO or QQQ: the substitute is stated, not hidden.
  await expect(notice).toContainText('VOO·QQQ 자료가 가상 예시 자료에 없어')
  await expect(notice).toContainText('LVA 60% · LVB 40%')
  await expect(notice).toContainText(
    '기간은 자료의 최근 10년(2016-11 – 2026-11)',
  )
  await expect(page.locator('.daily .terms')).toContainText('2016-11 – 2026-11')
  await expect(page.locator('.daily .terms')).toContainText('초기 1,000만원')

  await page.locator('input[type=file]').setInputFiles({
    name: 'voo-qqq.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(personal())),
  })
  await expect(notice).toContainText(
    'VOO 60% · QQQ 40% 비중 그대로 계산합니다.',
  )
  await expect(notice).toContainText('자료가 10년보다 짧아 있는 기간 전체')
  await expect(page.locator('.daily .names')).toContainText('VOO60%')
  await expect(page.locator('.daily .dataSources')).toContainText(
    '주가·배당내 파일 · 검산 전용 가상 종목',
  )
  const flow = page.getByRole('group', {
    name: /원금, 평가액, 매도 후 수령액/,
  })
  await expect(flow.locator('.unavailable')).toContainText(
    '실제 종목의 세금 분류를 확인할 수 없습니다.',
  )
  await audit(page)

  // Closing the notice stops reusing the monthly plan.
  await notice.getByRole('button', { name: '알림 닫기' }).click()
  await expect(notice).toHaveCount(0)
  await page
    .getByRole('group', { name: '계산 방식' })
    .getByRole('button', { name: /가상 과거 재현/ })
    .click()
  await expect(page.locator('.figure')).toHaveText('116,975,216원')
})
