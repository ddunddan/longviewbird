import { test, expect, type Page } from '@playwright/test'

/** The points of the longest line and how wide it is drawn. */
const drawn = (page: Page, plot: string) =>
  page.locator(plot + ' svg polyline').evaluateAll((lines) =>
    lines
      .map((line) => ({
        points: line.getAttribute('points')!.split(' '),
        width: line.getBoundingClientRect().width,
      }))
      .sort((a, b) => b.points.length - a.points.length)
      .at(0)!,
  )

test('긴 일별 선은 겹치지 않을 만큼만 찍고 간격을 알린다', async ({ page }) => {
  await page.goto('/#daily')
  const note = page.locator('.daily .bounds')
  await expect(note).toContainText(/선은 \d+거래일 간격/)
  const all = await drawn(page, '.daily .plot')
  expect(all.points.length).toBeGreaterThan(50)
  expect(all.points.length).toBeLessThan(all.width / 3 + 6)
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
})

test('하락 분석의 선은 도달한 날과 짚은 날을 지난다', async ({ page }) => {
  await page.goto('/#risk')
  const chart = page.getByRole('slider', { name: '일별 낙폭 탐색' })
  await expect(page.locator('.riskBounds')).toContainText('거래일 간격')
  const line = await drawn(page, '.plot')
  expect(line.points.length).toBeLessThan(line.width / 3 + 30)
  const at = (selector: string) =>
    chart
      .locator(selector)
      .evaluateAll((dots) =>
        dots.map((d) =>
          [d.getAttribute('cx'), d.getAttribute('cy')]
            .map((v) => Number(v).toFixed(2))
            .join(','),
        ),
      )
  for (const dot of await at('circle')) expect(line.points).toContain(dot)
  await chart.focus()
  for (const key of ['PageDown', 'ArrowLeft', 'ArrowLeft'])
    await page.keyboard.press(key)
  const moved = await drawn(page, '.plot')
  for (const dot of await at('circle')) expect(moved.points).toContain(dot)
})

test('종목 비교의 선도 솎는다', async ({ page }) => {
  await page.goto('/#risk')
  await page.getByRole('button', { name: '종목 비교' }).click()
  await expect(page.locator('.cmpDates')).toContainText('거래일 간격')
  const line = await drawn(page, '.cmpPlot')
  expect(line.points.length).toBeLessThan(line.width / 3 + 6)
})
