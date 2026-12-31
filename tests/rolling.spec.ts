import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { korean } from './us'

const number = (text: string) => Number(text.replace(/[^\d.-]/g, ''))
/** Records every amount the headline shows from now on. */
const record = (page: Page) =>
  page.evaluate(() => {
    const seen: string[] = []
    Object.assign(window, { seen })
    const look = () => {
      const text = document.querySelector('.figure')?.textContent
      if (text && text !== seen.at(-1)) seen.push(text)
    }
    look()
    // Every change, also when two of them share a frame.
    new MutationObserver(look).observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
    })
  })
const recorded = (page: Page) =>
  page.evaluate(() => (window as unknown as { seen: string[] }).seen)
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

test.describe('움직임', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } })

  test('조건을 바꾸면 금액이 이전 값에서 새 값으로 움직인다', async ({
    page,
  }) => {
    await page.goto(korean)
    const figure = page.locator('.figure')
    await expect(figure).toHaveText('113,038,973원')
    await record(page)
    await page.getByRole('button', { name: '투자 조건 바꾸기' }).click()
    await page.getByLabel('월 적립금').fill('70')
    await page.locator('dialog .primary').click()
    await expect(figure).toBeInViewport({ ratio: 1 })
    await expect(page.locator('.rolling.run')).toHaveCount(0)
    const seen = (await recorded(page)).map(number)
    expect(seen[0]).toBe(113038973)
    expect(seen.length).toBeGreaterThan(4)
    expect(seen).toEqual([...seen].sort((a, b) => a - b))
    // Both rows of amounts settle on the calculated value.
    const end = await figure.textContent()
    expect(number(end!)).toBe(seen.at(-1))
    await expect(page.locator('.flow')).toContainText(end!)
  })

  test('그래프를 훑거나 통화를 바꿀 때는 움직이지 않는다', async ({ page }) => {
    await page.goto(korean)
    await page.locator('.figure').waitFor()
    await record(page)
    const graph = page.getByRole('slider')
    await graph.focus()
    await page.keyboard.press('Home')
    await expect(page.locator('.figure')).toHaveText('10,000,000원')
    await page.keyboard.press('Escape')
    await expect(page.locator('.figure')).toHaveText('113,038,973원')
    await page.getByText('달러', { exact: true }).click()
    await expect(page.locator('.figure')).toContainText('$')
    expect(await recorded(page)).toHaveLength(4)
  })

  test('일별 분석도 다시 계산하면 이전 금액에서 움직인다', async ({ page }) => {
    await page.goto('/#daily')
    const figure = page.locator('.daily .figure')
    const before = number((await figure.textContent())!)
    await record(page)
    await page.getByRole('button', { name: '투자 조건 바꾸기' }).click()
    await page.getByLabel('월 적립금').fill('70')
    await page.locator('dialog .primary').click()
    await expect(figure).not.toHaveText(before.toLocaleString('ko-KR') + '원')
    await expect(page.locator('.rolling.run')).toHaveCount(0)
    const seen = (await recorded(page)).map(number)
    expect(seen[0]).toBe(before)
    expect(seen.length).toBeGreaterThan(4)
    expect(number((await figure.textContent())!)).toBe(seen.at(-1))
  })
})

test('움직임을 줄인 기기에서는 바로 새 금액을 보여준다', async ({ page }) => {
  await page.goto(korean)
  await expect(page.locator('.figure')).toHaveText('113,038,973원')
  await record(page)
  await page.getByRole('button', { name: '3년 뒤' }).click()
  await expect(page.locator('.titleline')).toContainText('3년 뒤 계좌 평가액')
  expect(await recorded(page)).toHaveLength(2)
})

test('3년 뒤를 누르면 모든 금액이 그때로 바뀐다', async ({ page }, info) => {
  await page.goto(korean)
  await page.locator('.modes').getByText('미래 가정').click()
  const figure = page.locator('.figure')
  const flow = page.locator('.flow')
  await expect(figure).toHaveText('108,630,060원')
  await page.getByRole('button', { name: '3년 뒤' }).click()
  await expect(page.getByRole('button', { name: '3년 뒤' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(figure).toHaveText('32,489,395원')
  await expect(flow).toHaveAttribute('aria-label', /^3년 뒤 기준/)
  await expect(flow).toContainText('3년 뒤 납입 원금28,000,000원')
  await expect(flow).toContainText('32,489,395원')
  // 15.4% of the gain is 643,366 won. Each amount is rounded by itself.
  await expect(flow).toContainText('31,846,029원')
  await expect(page.locator('.receipt strong')).toContainText('31,846,029원')
  await expect(page.locator('.receipt summary')).toContainText('3년 뒤')
  await expect(page.locator('.scenarioCard').nth(1)).toContainText(
    '32,489,395원',
  )
  await expect(page.getByRole('slider')).toHaveAttribute(
    'aria-valuetext',
    /^36개월 차/,
  )
  await page.evaluate(() => document.fonts.ready)
  await page.mouse.move(0, 0)
  await page.screenshot({
    path: 'docs/period-' + info.project.name + '.png',
    fullPage: true,
  })
  await audit(page)
  // New conditions start from their own end again.
  await page.getByRole('button', { name: '투자 조건 바꾸기' }).first().click()
  await page.locator('dialog .primary').click()
  await expect(figure).toHaveText('108,630,060원')
  await expect(
    page.getByRole('button', { name: '전체', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
})

test('일별 분석의 시점은 시작한 날부터 센다', async ({ page }) => {
  await page.goto('/#daily')
  await page.locator('.daily .figure').waitFor()
  const [, from] = (await page.locator('.bounds').textContent())!.match(
    /(\d{4}\.\d\d\.\d\d)/,
  )!
  await page.getByRole('button', { name: '3년 뒤' }).click()
  await expect(page.locator('.titleline')).toContainText('3년 뒤 계좌 평가액')
  const text = (await page.locator('.bounds').textContent())!
  const [first, last] = text.match(/\d{4}\.\d\d\.\d\d/g)!
  expect(first).toBe(from)
  const days =
    (Date.parse(last.replaceAll('.', '-')) -
      Date.parse(first.replaceAll('.', '-'))) /
    86_400_000
  expect(days).toBeGreaterThan(1085)
  expect(days).toBeLessThanOrEqual(1096)
  const figure = await page.locator('.figure').textContent()
  await expect(page.locator('.daily .flow')).toContainText(figure!)
})
