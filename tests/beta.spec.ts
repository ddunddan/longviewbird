import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

async function checkAccessibility(page: Page) {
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
test('공통 및 종목별 기간 비교, 키보드와 단일 종목 복귀', async ({
  page,
}, info) => {
  await page.goto('/#risk')
  await page.getByRole('button', { name: '종목 비교' }).click()
  const chart = page.getByRole('slider', { name: '종목별 가격 지수 탐색' })
  await expect(chart).toBeVisible()
  const rows = page.locator('.cmpRow')
  await expect(rows).toHaveCount(3)
  await expect(rows.first()).toContainText('가격 CAGR')
  await expect(page.locator('.cmpBar')).toContainText('가상 주가')
  await expect(rows.first()).toContainText('2021-01-04')
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({
    path: 'docs/comparison-' + info.project.name + '.png',
    fullPage: true,
  })
  await checkAccessibility(page)
  await chart.press('Home')
  await expect(chart).toHaveAttribute(
    'aria-valuetext',
    /^2021-01-04.*LVA 100.00.*LVC 100.00/,
  )
  await page.getByRole('button', { name: '종목별 기간' }).click()
  await chart.press('Home')
  await expect(chart).toHaveAttribute(
    'aria-valuetext',
    /^2015-01-02.*LVA 100.00.*LVC —/,
  )
  await expect(rows.last()).toContainText('2021-01-04')
  await page.getByRole('button', { name: 'LVB', exact: true }).click()
  await page.getByRole('button', { name: 'LVA', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('2~5개')
  await expect(rows).toHaveCount(0)
  await page.getByRole('button', { name: 'LVB', exact: true }).click()
  await page.getByRole('button', { name: '1년', exact: true }).click()
  await expect(rows).toHaveCount(2)
  await page.getByRole('button', { name: 'LVC 하락 분석 열기' }).click()
  await expect(page.getByLabel('분석 종목')).toHaveValue('LVC')
  await expect(page.locator('.riskView .figure')).toBeVisible()
})
test('공개 베타 도움말, 저장소 차단과 파일 형식 오류 복구', async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get: () => {
        throw new Error('blocked')
      },
    }),
  )
  await page.goto('/')
  await page.getByRole('button', { name: '조건 저장' }).click()
  await expect(page.getByRole('alert')).toContainText('저장소')
  const beta = page.getByRole('button', { name: '공개 베타 안내' })
  await beta.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toHaveCount(1)
  await expect(dialog).toContainText('서버에 보내지 않습니다')
  await checkAccessibility(page)
  await page.keyboard.press('Escape')
  await expect(beta).toBeFocused()
  await page.getByRole('button', { name: '일별 분석' }).click()
  await page.locator('.daily .figure').waitFor()
  await beta.click()
  await expect(dialog).toHaveCount(1)
  await page.keyboard.press('Escape')
  await page.locator('input[type=file]').setInputFiles({
    name: 'broken.json',
    mimeType: 'application/json',
    buffer: Buffer.from('null'),
  })
  await expect(page.getByRole('alert')).toContainText('Longviewbird 일별 자료')
  await page.getByRole('button', { name: '기본 자료로 복귀' }).click()
  await expect(page.locator('.daily .figure')).toBeVisible()
})

test('이전 주소의 분석 메뉴를 새 주소로 연결하고 저장 조건은 분리한다', async ({
  page,
  baseURL,
}) => {
  // Every unbundled Vite module goes through the proxy below, so a loaded
  // machine or a CI runner needs more than the default waits.
  test.slow()
  const wait = { timeout: 20_000 }
  const oldOrigin = 'https://longview-invest-simulator.soonlio.workers.dev'
  const newOrigin = 'https://longviewbird.soonlio.workers.dev'
  // Intercept both origins. Serve the local app and keep Vite HMR offline.
  await page.routeWebSocket('**/*', () => {})
  await page.addInitScript(() =>
    localStorage.setItem('longviewbird:welcome:1', 'seen'),
  )
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (![oldOrigin, newOrigin].includes(url.origin)) return route.abort()
    const local = new URL(baseURL!)
    local.pathname = url.pathname
    local.search = url.search
    const response = await page.request.get(local.href)
    await route.fulfill({ response })
  })
  await page.goto(oldOrigin)
  await page.locator('.save').click()
  for (const hash of ['#daily', '#risk']) {
    await page.goto(oldOrigin + '/' + hash)
    const link = page.locator('.addressNotice a')
    await expect(link).toHaveAttribute('href', newOrigin + '/' + hash, wait)
    await link.click()
    await expect(page).toHaveURL(newOrigin + '/' + hash, wait)
    await expect(
      page.locator(hash === '#risk' ? '.riskView .figure' : '.daily .figure'),
    ).toBeVisible(wait)
    await expect(page.locator('.addressNotice')).toHaveCount(0)
    // Saved conditions stay behind; only the closed first guide is remembered.
    expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([
      'longviewbird:welcome:1',
    ])
  }
  await page.goto(oldOrigin)
  await expect(page.locator('.save')).toHaveAttribute(
    'aria-pressed',
    'true',
    wait,
  )
})
