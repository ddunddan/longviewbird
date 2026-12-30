import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { us } from './us'

async function audit(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .withRules(['label-content-name-mismatch', 'target-size'])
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
async function edit(page: Page) {
  if (!(await page.getByLabel('처음 넣는 돈').isVisible()))
    await page.locator('.accountInputs > summary').click()
}

test('지금 조건을 A로 두고 세 포트폴리오를 세금까지 비교한다', async ({
  page,
}, info) => {
  await page.goto(us)
  await page.locator('.planCompare').click()
  await expect(page).toHaveURL(/#portfolio$/)
  const top = page.locator('.folioTop')
  await expect(top.locator('li')).toHaveCount(3)
  await expect(top.locator('li').first()).toContainText('VOO 60 · QQQ 40')
  await expect(top.locator('li').first()).toContainText('98,619,351원')
  await expect(top.locator('.pensionGap')).toHaveText(
    '이 가정에서는 B가 C보다 3,624,887원 더 남습니다.',
  )
  await expect(page.locator('.folioDrop')).toContainText(
    'C는 A보다 15,868,691원 덜 잃습니다.',
  )
  await page.evaluate(() => {
    ;(document.activeElement as HTMLElement)?.blur()
    return document.fonts.ready
  })
  await page.screenshot({
    path: 'docs/portfolio-' + info.project.name + '.png',
    fullPage: true,
  })
  const graph = page.getByRole('slider')
  await graph.focus()
  await page.keyboard.press('Home')
  await expect(graph).toHaveAttribute(
    'aria-valuetext',
    '시작 · A 10,000,000원 · B 10,000,000원 · C 10,000,000원 · 넣은 돈 10,000,000원',
  )
  await page.keyboard.press('ArrowRight')
  await expect(graph).toHaveAttribute('aria-valuetext', /^1년 뒤/)
  await page.locator('.accountNotes summary').click()
  await edit(page)
  await audit(page)
})

test('종목을 바꾸고 비중을 맞추면 결과가 따라 바뀐다', async ({ page }) => {
  await page.goto('/#portfolio')
  const top = page.locator('.folioTop')
  await page.getByRole('button', { name: '구성 바꾸기: 포트폴리오 B' }).click()
  const editor = page.locator('.accountInputs')
  await expect(
    editor.getByRole('button', { name: 'B', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
  await page.getByLabel('B VOO 비중').fill('70')
  await expect(page.getByRole('alert')).toContainText('70%')
  // The other portfolios stay on screen while one is being typed.
  await expect(top.locator('li')).toHaveCount(2)
  await page.getByLabel('종목 추가').selectOption('NVDA')
  await expect(page.getByLabel('B NVDA 비중')).toHaveValue('30')
  await expect(top.locator('li')).toHaveCount(3)
  await page.getByLabel('NVDA 연 가격수익률').fill('20')
  await expect(top.locator('.pensionGap')).toContainText('B가 C보다')
  await page.getByLabel('해마다 팔고 사서').check()
  await expect(page.locator('.folioTable')).toContainText('비중 맞추며 낸 세금')
  await expect(top).toContainText('해마다 맞춤')
  await audit(page)
  await page.getByRole('button', { name: '포트폴리오 B 빼기' }).click()
  await expect(top.locator('li')).toHaveCount(2)
  await page.getByRole('button', { name: '추가', exact: true }).click()
  await expect(top.locator('li')).toHaveCount(3)
})

test('다른 화면에 다녀와도 구성이 남고 초기화하면 지금 조건으로 돌아온다', async ({
  page,
}) => {
  await page.goto('/#portfolio')
  await edit(page)
  await page.getByLabel('투자 기간').fill('30')
  await expect(page.locator('.folioTop h2')).toContainText('30년 뒤')
  await page.getByRole('button', { name: '투자 시뮬레이터로' }).click()
  await expect(page.locator('.figure')).toBeVisible()
  await page.locator('.planCompare').click()
  await expect(page.locator('.folioTop h2')).toContainText('30년 뒤')
  await edit(page)
  await page
    .getByRole('button', { name: '투자 시뮬레이터 조건으로 초기화' })
    .click()
  await expect(page.locator('.folioTop h2')).toContainText('10년 뒤')
})

test('배당이 2,000만원을 넘거나 조건이 틀리면 세후 금액을 만들지 않는다', async ({
  page,
}) => {
  await page.goto('/#portfolio')
  await edit(page)
  await page.getByLabel('처음 넣는 돈').fill('100000')
  await expect(page.locator('.folioTop h2')).toContainText('계좌 평가액')
  await expect(page.locator('.folioTop')).toContainText('2,000만원을 넘습니다')
  await expect(page.locator('.folioTable')).not.toContainText('모두 팔 때')
  await audit(page)
  await page.getByLabel('투자 기간').fill('')
  await expect(page.getByRole('alert')).toContainText('투자 기간')
  await expect(page.locator('.folioTop')).toHaveCount(0)
  await audit(page)
})
