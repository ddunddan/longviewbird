import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

async function audit(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze()
  expect(
    result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
  ).toEqual([])
}

// A synthetic SMH-labelled series that starts before the fund's inception
// date. No actual market data.
function earlySmh() {
  const prices: Record<string, string> = {}
  for (
    let t = Date.UTC(2011, 0, 3);
    t <= Date.UTC(2013, 0, 31);
    t += 86400000
  ) {
    const d = new Date(t)
    if ([0, 6].includes(d.getUTCDay())) continue
    prices[d.toISOString().slice(0, 10)] = (40 + (t % 7)).toFixed(2)
  }
  return {
    source: '검산 전용 가상 종목',
    version: 1,
    asOf: '2013-01-31',
    instruments: {
      SMH: { prices, adjusted: prices, splits: {}, dividends: [] },
    },
  }
}

test('테마 전환, 공개 범위, 없는 테마와 접근성', async ({ page }, info) => {
  await page.goto('/')
  await page.getByRole('button', { name: '테마 탐색' }).click()
  await expect(page).toHaveURL(/#themes$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('테마 탐색')
  await expect(page.getByRole('button', { name: '테마 탐색' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(
    page.getByRole('button', { name: '투자 시뮬레이터' }),
  ).toHaveAttribute('aria-pressed', 'false')
  const picker = page.getByRole('group', { name: '테마 선택' })
  await expect(picker.getByRole('button')).toHaveCount(12)
  await expect(page.locator('.fundCard')).toHaveCount(3)
  await expect(page.locator('.priceNotice')).toContainText('실시간')

  // Keyboard selection updates the address without reloading the page.
  await picker.getByRole('button', { name: /반도체/ }).focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#themes\/semiconductor$/)
  await expect(page.locator('#theme-title')).toHaveText('반도체')
  const smh = page.getByRole('article', { name: /SMH/ })
  await expect(smh).not.toContainText(/총보수|순자산|스프레드|[0-9]%/)
  await expect(smh.getByRole('link')).toHaveCount(0)
  await page.evaluate(() => (document.activeElement as HTMLElement).blur())
  await page.screenshot({ path: 'docs/themes-' + info.project.name + '.png' })
  await audit(page)

  await page.goto('/#themes/datacenter')
  const dtcr = page.getByRole('article', { name: /DTCR/ })
  await expect(dtcr).toContainText('통신탑')
  await expect(dtcr).toContainText('VPN')

  await page.goto('/#themes/aquaculture')
  await expect(page.locator('.fundCard')).toHaveCount(0)
  await expect(page.locator('.noFund')).toContainText(
    '적합한 미국 상장 ETF가 없습니다',
  )
  await expect(page.locator('.noFund')).toContainText('FISN')
  await expect(page.locator('.noFund')).toContainText('KSEA')
  await expect(page.locator('.priceNotice')).toHaveCount(0)
  await expect(
    picker.getByRole('button', { name: /수산·양식/ }),
  ).toBeInViewport()
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
  ).toBe(false)
  await audit(page)

  await page.getByRole('button', { name: '선정 기준과 한계' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('생존 편향')
  await expect(dialog).toContainText('청산된 테마 ETF')
  await audit(page)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})

test('테마 종목을 하락 분석으로 넘기고 설정일 이전 자료를 제외한다', async ({
  page,
}) => {
  await page.goto('/#themes/semiconductor')
  await page
    .getByRole('article', { name: /SMH/ })
    .getByRole('button', { name: '하락 분석에서 열기' })
    .click()
  await expect(page).toHaveURL(/#risk$/)
  const notice = page.locator('.focusNotice')
  await expect(notice).toContainText('SMH 자료가 가상 예시 자료에 없습니다')
  await expect(page.locator('.riskView .figure')).toHaveCount(0)

  await page.locator('input[type=file]').setInputFiles({
    name: 'smh.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(earlySmh())),
  })
  await expect(page.getByLabel('분석 종목')).toHaveValue('SMH')
  await expect(notice).toContainText('SMH 자료를 분석합니다')
  await expect(notice).toContainText('2011-12-20')
  await expect(notice).toContainText('2011-01-03')
  await expect(page.locator('.riskMeta')).toContainText('2011-12-20')
  await expect(page.locator('.peakFacts')).toContainText('52주')
  await expect(page.locator('.sourceLabel')).toContainText('실시간 미지원')
  await audit(page)

  await notice.getByRole('button', { name: '선택 해제' }).click()
  await expect(notice).toHaveCount(0)
})

test('파일 없이 선택한 테마 종목의 미래 가정을 계산하고 저장한다', async ({
  page,
}) => {
  await page.goto('/#themes/water')
  const fiw = page.getByRole('article', { name: /FIW/ })
  const start = fiw.getByRole('button', { name: '투자 시뮬레이션' })
  await start.focus()
  await page.keyboard.press('Enter')
  const editor = page.getByRole('dialog')
  await expect(editor.getByLabel('FIW 비중')).toHaveValue('100')
  await expect(
    editor.getByLabel('FIW 연 가격수익률', { exact: true }),
  ).toHaveValue('0')
  await expect(
    editor.getByRole('button', { name: '가상 과거 재현' }),
  ).toBeDisabled()
  await editor.getByLabel('FIW 연 가격수익률', { exact: true }).fill('10')
  await editor.getByLabel(/월 적립금/).fill('0')
  await editor.getByLabel(/투자 기간/).fill('10')
  await editor.getByRole('button', { name: '조건 적용' }).click()
  await expect(page.locator('.names')).toContainText('FIW')
  await expect(page.locator('.figure').first()).toContainText('25,937,425')
  await expect(page.locator('.modes button').first()).toBeDisabled()
  await page.locator('.save').click()
  await page.reload()
  await page.getByRole('button', { name: /저장한 조건/ }).click()
  await page.locator('.savedItem button').first().click()
  await expect(page.locator('.names')).toContainText('FIW')
  await page.locator('.modes button').nth(1).click()
  await expect(page.locator('.focusNotice')).toContainText('FIW')
  await expect(page.locator('.daily .figure')).toHaveCount(0)
})

test('테마에서 파일 불일치, 투자, 같은 파일로 하락 분석과 복귀', async ({
  page,
}) => {
  await page.goto('/#themes/semiconductor')
  const card = page.getByRole('article', { name: /SMH/ })
  await card.getByRole('button', { name: '내 파일로 재현' }).click()
  const data = earlySmh()
  const upload = async (instruments: object) =>
    page.locator('input[type=file]').setInputFiles({
      name: 'prices.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ ...data, instruments })),
    })
  await upload({ OTHER: data.instruments.SMH })
  await expect(page.locator('.focusNotice')).toContainText('지금 열린 파일')
  await expect(page.locator('.daily .figure')).toHaveCount(0)
  await audit(page)
  await upload({ OTHER: data.instruments.SMH, ...data.instruments })
  await expect(page.locator('.daily .names')).toHaveText(/SMH\s*100%/)
  await expect(page.locator('.daily .terms')).toContainText('2011-12')
  await page.getByRole('button', { name: '테마 탐색' }).click()
  await page.getByRole('button', { name: /반도체/ }).click()
  await expect(card).toContainText('2013-01-31')
  await card.getByRole('button', { name: '하락 분석에서 열기' }).click()
  await expect(page.getByLabel('분석 종목')).toHaveValue('SMH')
  await expect(page.locator('.riskMeta')).toContainText('2011-12-20')
  await page.getByLabel('분석 종목').selectOption('OTHER')
  await expect(page.locator('.focusNotice')).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.sourceLabel')).toContainText('가상 주가')
})

test('개인 파일은 테마에서 닫거나 월별 화면으로 돌아가면 비운다', async ({
  page,
}) => {
  await page.goto('/#themes/semiconductor')
  const open = page
    .getByRole('article', { name: 'SMH' })
    .getByRole('button', { name: '하락 분석에서 열기' })
  const upload = async () => {
    await open.click()
    await expect(page.locator('.focusNotice')).toContainText('가상 예시 자료')
    await page.locator('input[type=file]').setInputFiles({
      name: 'fixture.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(earlySmh())),
    })
    await expect(page.getByLabel('분석 종목')).toHaveValue('SMH')
    await page.getByRole('button', { name: '테마 탐색' }).click()
    await page.getByRole('button', { name: /반도체/ }).click()
    await expect(page.locator('.fileClose').first()).toContainText(
      '마지막 종가',
    )
  }
  await upload()
  await page.getByRole('button', { name: '파일 닫기' }).click()
  await expect(page.locator('.fileClose')).toHaveCount(0)
  await upload()
  await page.getByRole('button', { name: '투자 시뮬레이터' }).click()
  await page.getByRole('button', { name: '하락 분석' }).click()
  await expect(page.locator('.sourceLabel')).toContainText('가상 주가')
})
