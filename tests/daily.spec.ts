import { readFile } from 'node:fs/promises'
import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('가상 일별 분석, 월말 투자 조건, 실제 관측일 탐색 및 접근성', async ({
  page,
}, info) => {
  await page.goto('/')
  await page.getByRole('button', { name: '일별 분석' }).click()
  const chart = page.getByRole('slider', { name: '일별 그래프 탐색' })
  await expect(chart).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await expect(page.locator('.daily .terms')).toContainText('2015-01 – 2026-11')
  await expect(page.locator('.daily .events.breakdown')).toContainText(
    '투자자 연환산 수익률 · XIRR',
  )
  await expect(page.locator('.daily .events.breakdown')).toContainText(
    '누적 시간가중 수익률 · TWR',
  )
  // Prices and the exchange rate name their own origins.
  const sources = page.locator('.daily .dataSources')
  await expect(sources).toContainText('주가·배당가상 예시 종목')
  await expect(sources).toContainText('환율미국 연준 H.10 실제 환율')
  await expect(
    page.getByRole('group', { name: '계산 방식' }).getByRole('button', {
      name: /일별 자료로 재현/,
    }),
  ).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.daily .dataset').first()).toContainText('H.10')
  await page.screenshot({ path: 'docs/daily-' + info.project.name + '.png' })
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
  await chart.focus()
  await chart.press('Home')
  await expect(chart).toHaveAttribute('aria-valuenow', '0')
  await chart.press('ArrowRight')
  await expect(chart).toHaveAttribute('aria-valuenow', '1')
  await page.getByRole('button', { name: '일별 투자 조건 변경' }).click()
  await page.getByRole('button', { name: 'LVC', exact: true }).click()
  await page.getByLabel('LVC 비중').fill('1')
  await expect(page.getByRole('button', { name: '분석 적용' })).toBeDisabled()
  await page.getByLabel('LVC 비중').fill('500')
  await expect(page.getByLabel('LVC 비중')).toHaveValue('33')
  await expect(page.locator('.capNote')).toContainText('LVC 비중을 33%로')
  await expect(page.getByRole('button', { name: '분석 적용' })).toBeEnabled()
  await page.getByLabel('LVC 비중').fill('33')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: '1년', exact: true })
    .click()
  await page.getByLabel(/월 적립금/).fill('10')
  await page.getByRole('button', { name: '분석 적용' }).click()
  await expect(page.locator('.daily .stats')).toContainText('11,200,000원')
  await page.getByRole('button', { name: '거래 원장', exact: true }).click()
  await expect(page.locator('dialog tbody tr').first()).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'LVC 전체' }).click()
  await expect(page.locator('.daily .names')).toHaveText(/LVC\s*100%/)
  await page.getByRole('button', { name: '투자 시뮬레이터' }).click()
  await expect(
    page.getByRole('slider', { name: '월별 그래프 탐색' }),
  ).toBeVisible()
})
test('개인 파일은 서버 전송 없이 검증하고 오류 시 이전 결과를 감춘다', async ({
  page,
}) => {
  await page.goto('/#daily')
  await page.locator('.daily .figure').waitFor()
  const uploads: string[] = []
  page.on('request', (r) => {
    if (r.method() !== 'GET' || r.url().includes('private-market'))
      uploads.push(r.url())
  })
  await page.getByRole('button', { name: '자료 안내' }).click()
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: '일별 JSON 예시 받기' }).click()
  const download = await downloading
  await page.keyboard.press('Escape')
  expect(download.suggestedFilename()).toBe('longviewbird-example.json')
  // v1 files exported before the rename must still work without conversion.
  await page.locator('input[type=file]').setInputFiles({
    name: 'longview-example.json',
    mimeType: 'application/json',
    buffer: await readFile(await download.path()),
  })
  await expect(page.locator('.daily .names')).toHaveText(/LVA\s*100%/)
  await page.locator('input[type=file]').setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"version":1}'),
  })
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.locator('.figure')).toHaveCount(0)
  await page.getByText('기본 자료로 복귀').click()
  await expect(page.locator('.daily .figure')).toBeVisible()
  expect(uploads).toEqual([])
})
