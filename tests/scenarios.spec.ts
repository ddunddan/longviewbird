import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { us } from './us'

test('미래 가정에서 비관·보통·낙관을 비교하고 차이와 통화를 바꾼다', async ({
  page,
}, info) => {
  await page.goto(us)
  await expect(page.locator('.scenarios')).toHaveCount(0)
  await page.locator('.edit').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: '미래 가정' }).click()
  await dialog.getByRole('button', { name: '40년', exact: true }).click()
  await dialog.locator('.primary').click()

  const panel = page.locator('.scenarios')
  const cards = panel.locator('.scenarioCard')
  await expect(cards).toHaveCount(3)
  await expect(cards.nth(0)).toContainText('연 3%491,215,341원')
  await expect(cards.nth(1)).toContainText('연 5%811,662,185원')
  await expect(cards.nth(2)).toContainText('연 7%1,385,515,582원')
  // The middle case is the plan itself, down to its after-tax amount.
  const figure = (await page.locator('.figure').innerText()).replace(/\s/g, '')
  await expect(cards.nth(1)).toContainText(figure)
  await expect(cards.nth(1)).toContainText(
    (await page.locator('.receipt strong').innerText()).trim(),
  )
  await expect(page.locator('.scenarioLine')).toHaveCount(2)
  await expect(page.locator('.lineName')).toHaveText(['낙관', '보통', '비관'])
  const audit = async () => {
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .withRules(['label-content-name-mismatch', 'target-size'])
      .analyze()
    expect.soft(result.violations.map((v) => v.id)).toEqual([])
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true)
  }
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({
    path: 'docs/scenarios-' + info.project.name + '.png',
    fullPage: true,
  })
  await panel.locator('summary').click()
  await expect(panel.locator('tbody tr')).toHaveCount(40)
  await expect(panel.locator('tbody tr').last()).toContainText(
    '40년2.5억4.9억8.1억13.9억',
  )
  await audit()

  const graph = page.getByRole('slider')
  await graph.focus()
  await page.keyboard.press('End')
  await expect(graph).toHaveAttribute(
    'aria-valuetext',
    /비관 491,215,341원 · 낙관 1,385,515,582원/,
  )
  await page.locator('.scenarioKey').click()
  await expect(page.locator('.scenarioLine')).toHaveCount(0)
  await expect(graph).not.toHaveAttribute('aria-valuetext', /비관/)
  await page.locator('.scenarioKey').click()

  await panel.getByRole('button', { name: '±1%p' }).click()
  await expect(cards.nth(0)).toContainText('연 4%')
  await expect(cards.nth(2)).toContainText('연 6%')
  await expect(cards.nth(1)).toContainText('811,662,185원')
  await page.getByText('달러', { exact: true }).click()
  await expect(cards.nth(1)).toContainText('$579,759')

  await page.locator('.modes').getByText('가상 과거 재현').click()
  await expect(panel).toHaveCount(0)
  await expect(page.locator('.scenarioLine')).toHaveCount(0)
})

test('상세 가정은 종목마다 가격수익률만 같은 폭으로 바꾼다', async ({
  page,
}) => {
  await page.goto(us)
  await page.locator('.edit').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: '미래 가정' }).click()
  await dialog.getByRole('button', { name: '종목별 상세' }).click()
  await dialog.getByLabel('QQQ 연 가격수익률', { exact: true }).fill('-1')
  await dialog.getByLabel('VOO 연 세전 배당률').fill('1.5')
  await dialog.locator('.primary').click()
  const cards = page.locator('.scenarioCard')
  await expect(cards.nth(0)).toContainText('VOO 3% · QQQ -3%')
  await expect(cards.nth(2)).toContainText('VOO 7% · QQQ 1%')
  await expect(page.locator('.futureSummary')).toContainText('VOO 5% / 1.5%')
})
