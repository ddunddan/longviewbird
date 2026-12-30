import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { us } from './us'

test('40년 과거는 부족한 앞쪽을 자체 생성했다고 밝히고 저장·복원된다', async ({
  page,
}, info) => {
  await page.goto(us)
  await expect(page.locator('.fillNotice')).toHaveCount(0)
  await page.locator('.edit').click()
  const dialog = page.getByRole('dialog')
  const period = dialog.getByLabel('투자 기간', { exact: true })
  await period.fill('41')
  await expect(dialog.getByRole('alert')).toContainText('1~40년')
  await expect(dialog.locator('.primary')).toBeDisabled()
  await period.fill('35')
  await expect(dialog.locator('.fillHint')).toContainText('25년')
  await dialog.getByRole('button', { name: '40년', exact: true }).click()
  await expect(period).toHaveValue('40')
  await period.scrollIntoViewIfNeeded()
  const audit = async () => {
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze()
    expect.soft(result.violations.map((v) => v.id)).toEqual([])
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true)
  }
  await audit()
  await dialog.locator('.primary').click()

  const notice = page.locator('.fillNotice')
  await expect(notice).toContainText('앞쪽 30년은 자체 생성')
  await expect(notice).toContainText('1985.12–2015.12')
  await expect(notice).toContainText('연 7%')
  await expect(page.locator('.filledKey')).toBeVisible()
  const graph = page.getByRole('slider')
  // Keeps the mouse that pressed the button off the chart.
  await page.mouse.move(0, 0)
  await graph.focus()
  await page.keyboard.press('Home')
  await expect(graph).toHaveAttribute(
    'aria-valuetext',
    /1985\.12.*자체 생성 구간/,
  )
  await page.keyboard.press('End')
  await expect(graph).not.toHaveAttribute('aria-valuetext', /자체 생성/)
  await page.keyboard.press('Escape')
  await page.evaluate(() => document.fonts.ready)
  await audit()
  await page.screenshot({
    path: 'docs/long-' + info.project.name + '.png',
    fullPage: true,
  })
  // The first decade lies before the recorded one, so all of it is generated.
  const period10 = page.getByRole('button', { name: '10년 뒤' })
  await period10.click()
  await expect(period10).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.titleline')).toContainText('10년 뒤 계좌 평가액')
  await graph.focus()
  await page.keyboard.press('End')
  await expect(graph).toHaveAttribute('aria-valuetext', /1995\.12.*자체 생성/)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '전체', exact: true }).click()

  const before = await page.locator('.figure').innerText()
  await page.locator('.save').click()
  await page.reload()
  await page.getByRole('button', { name: /저장한 조건/ }).click()
  await dialog.locator('.savedItem button').first().click()
  await expect(page.locator('.figure')).toHaveText(before)

  await page.locator('footer').getByText('계산 기준').click()
  await expect(dialog).toContainText('자체 생성한 앞쪽 30년')
  await page.keyboard.press('Escape')
  await notice.getByRole('button', { name: /미래 가정으로 보기/ }).click()
  await expect(page.locator('.terms')).toContainText('40년')
  await expect(page.locator('.futureSummary')).toContainText('운용사 전망')
  await page.locator('.edit').click()
  const guide = dialog.locator('.rateGuide')
  await guide.locator('summary').click()
  await expect(guide).toContainText('배당을 뺀 가격수익률')
  await expect(guide.getByRole('link')).toHaveCount(2)
  await guide.scrollIntoViewIfNeeded()
  await audit()
  await dialog.getByRole('button', { name: '종목별 상세' }).click()
  await dialog.locator('.rateGuide summary').click()
  await expect(dialog.locator('.rateGuide')).toContainText('약 5.5%')
  await page.keyboard.press('Escape')
  await expect(notice).toHaveCount(0)
  await page.locator('.modes').getByText('일별 자료로 재현').click()
  await expect(page.locator('.focusNotice')).toContainText(
    '일별 분석은 최대 30년까지',
  )
})

test('계좌 비교는 40년과 누적 1,000% 초과 수익률을 계산한다', async ({
  page,
}) => {
  await page.goto('/#accounts')
  const inputs = page.locator('.accountInputs')
  if (!(await inputs.evaluate((e: HTMLDetailsElement) => e.open)))
    await inputs.locator('summary').click()
  await page.getByLabel('투자 기간').fill('40')
  await page.getByLabel('ETF 누적 수익률').fill('1397')
  await expect(page.locator('.accountBalance')).toHaveText('107,790,000원')
  await page.getByLabel('투자 기간').fill('41')
  await expect(page.getByRole('alert')).toContainText('1~40년')
})
