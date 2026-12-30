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
  if (!(await page.getByLabel('지금 나이').isVisible()))
    await page.locator('.accountInputs > summary').click()
}

test('매달 넣은 연금저축이 세금을 빼고 얼마로 돌아오는지 보여준다', async ({
  page,
}, info) => {
  await page.goto('/')
  await page.getByRole('button', { name: '목표·세금', exact: true }).click()
  await page.getByRole('button', { name: '연금저축 적립' }).click()
  await expect(page).toHaveURL(/#pension$/)
  const main = page.locator('#main')
  await expect(page.locator('.pensionMonthly')).toHaveText('1,876,440원')
  await expect(page.locator('.pensionFlow')).toContainText('180,000,000원')
  await expect(page.locator('.pensionFlow')).toContainText('407,687,953원')
  await expect(page.locator('.pensionFlow')).toContainText('450,345,620원')
  await expect(main).toContainText('27,000,000원')
  await expect(page.locator('.pensionCases > div')).toHaveCount(3)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({
    path: 'docs/pension-' + info.project.name + '.png',
    fullPage: true,
  })
  const graph = page.getByRole('slider')
  await expect(graph).toHaveAttribute('aria-valuenow', '60')
  await graph.focus()
  await page.keyboard.press('Home')
  await expect(graph).toHaveAttribute('aria-valuetext', /만 30세 · 잔액 0원/)
  await page.keyboard.press('End')
  await expect(graph).toHaveAttribute('aria-valuetext', /만 80세 · 잔액 0원/)
  await page.locator('.pensionYears summary').click()
  await expect(page.locator('.pensionYears tbody tr')).toHaveCount(50)
  await page.locator('.accountNotes summary').click()
  const notes = page.locator('.accountNotes')
  await expect(notes).toContainText('KR-PENSION-2027.1 · 2026-12-25 확인')
  await expect(notes).toContainText('공제율 15%와 12%는 소득세 공제입니다')
  await edit(page)
  await page.locator('.rateGuide summary').click()
  await expect(page.locator('.rateGuide')).toContainText('배당을 포함해')
  await audit(page)
})

test('일찍 시작한 계획과 늦게 시작한 계획을 같은 조건으로 비교한다', async ({
  page,
}, info) => {
  await page.goto('/#pension')
  const starts = page.locator('.pensionStarts')
  await expect(starts.locator('li')).toHaveCount(3)
  await expect(starts.locator('.pensionGap')).toHaveText(
    '지금 시작하면 10년 뒤에 시작할 때보다 60,000,000원을 더 넣고, 60세에 204,785,710원을 더 모읍니다.',
  )
  await expect(starts.locator('li').nth(1)).toContainText('292,867,260원')
  await expect(starts.locator('li').nth(2)).toContainText('202,902,243원')
  await expect(starts).toContainText('35세부터는 매월 70만원이 필요합니다.')
  await expect(starts).toContainText('40세부터는 매월 101만원이 필요합니다.')
  await page.evaluate(() => document.fonts.ready)
  await starts.screenshot({
    path: 'docs/pension-starts-' + info.project.name + '.png',
  })
  await edit(page)
  await page.getByLabel('매월 납입').fill('150')
  await expect(starts).toContainText('따라잡을 수 없습니다')
  await page.getByLabel('모으는 동안 연 수익률').fill('-5')
  await expect(starts).toContainText('줄어든 돈')
  await expect(starts).toContainText('돈이 불어나지 않습니다')
  await audit(page)
  await page.getByLabel('납입 기간').fill('1')
  await expect(starts).toContainText('비교하지 않습니다')
  await expect(starts.locator('li')).toHaveCount(0)
})

test('1,500만원을 넘으면 알리고 더 오래 나눠 받는 조건으로 바꾼다', async ({
  page,
}) => {
  await page.goto('/#pension')
  await expect(page.locator('.pensionOver')).toContainText('20번')
  await expect(page.locator('.pensionOver')).toContainText('100세까지')
  await edit(page)
  await page.getByLabel('매월 납입').fill('30')
  await page
    .getByRole('button', { name: '23년에 나눠 받아 낮은 세율로 보기' })
    .click()
  await expect(page.getByLabel('받는 기간')).toHaveValue('23')
  await expect(page.locator('.pensionOver')).toHaveCount(0)
  await expect(page.locator('.accountResults')).toContainText(
    '5.5% → 4.4% → 3.3%',
  )
  await page.getByLabel('돌려받은 세금도').check()
  await expect(page.locator('.accountResults')).toContainText('다시 넣었습니다')
  const local = page.getByText('연장되면 16.5%가 됩니다')
  await expect(local).toBeVisible()
  await page.getByLabel('세액공제율').selectOption('none')
  await expect(local).toBeHidden()
  await expect(page.locator('.accountResults')).toContainText('과세 대상의')
  await audit(page)
})

test('받을 수 없는 조건은 이유를 알리고 가능한 값으로 고쳐 준다', async ({
  page,
}) => {
  await page.goto('/#pension')
  await edit(page)
  await page.getByLabel('받기 시작하는 나이').fill('50')
  await expect(page.getByRole('alert')).toContainText('만 55세')
  await expect(page.locator('.pensionMonthly')).toHaveCount(0)
  await page.getByRole('button', { name: '60세부터 받기' }).click()
  await expect(page.locator('.pensionMonthly')).toHaveText('1,876,440원')
  await page.getByLabel('처음 넣는 돈').fill('1300')
  await expect(page.getByRole('alert')).toContainText('1,800만원')
  await page.getByRole('button', { name: '1200만원으로' }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.getByLabel('받는 기간').fill('')
  await expect(page.getByRole('alert')).toBeVisible()
  await audit(page)
  await page.getByRole('button', { name: '예시로 초기화' }).click()
  await expect(page.locator('.pensionMonthly')).toHaveText('1,876,440원')
})

test('미래 가정의 금액과 기간, 수익률을 연금 계산으로 이어 간다', async ({
  page,
}) => {
  await page.goto(us)
  await expect(page.locator('.pensionPrompt')).toHaveCount(0)
  await page.locator('.modes').getByText('미래 가정').click()
  await page.getByRole('button', { name: '연금저축으로 계산하기' }).click()
  await expect(page.locator('.pensionCarry')).toContainText('VOO, QQQ')
  await expect(page.locator('.pensionFlow')).toContainText(
    '처음 1,000만원, 매월 50만원씩 10년',
  )
  await expect(page.locator('.pensionTop h2')).toContainText('55세부터')
  await page
    .getByRole('button', { name: '투자 시뮬레이터', exact: true })
    .click()
  await expect(page.locator('.names')).toContainText('VOO')
  await page.getByRole('button', { name: '목표·세금', exact: true }).click()
  await page.getByRole('button', { name: '연금저축 적립' }).click()
  // The plan stays with its notice until it is reset.
  await expect(page.locator('.pensionCarry')).toContainText('VOO, QQQ')
  await expect(page.locator('.pensionFlow')).toContainText(
    '처음 1,000만원, 매월 50만원씩 10년',
  )
  if (!(await page.getByLabel('지금 나이').isVisible()))
    await page.locator('.accountInputs > summary').click()
  await page.getByRole('button', { name: '예시로 초기화' }).click()
  await expect(page.locator('.pensionCarry')).toHaveCount(0)
  await expect(page.locator('.pensionMonthly')).toHaveText('1,876,440원')
})
