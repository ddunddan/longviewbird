import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const screens = [
  '',
  '#daily',
  '#risk',
  '#themes',
  '#accounts',
  '#pension',
  '#fire',
  '#life',
  '#portfolio',
  '#split',
  '#harvest',
  '#goal',
  '#dividend',
]
async function visit(page: Page, hash: string) {
  await page.goto('/' + hash)
  await page
    .locator(
      '.figure, .themePicker small, .accountBalance, .pensionMonthly, .folioTop',
    )
    .first()
    .waitFor()
  await page.evaluate(() => document.fonts.ready)
}
for (const hash of screens) {
  test(`${hash || '홈'} 버튼 이름, 터치 영역과 글자 200% 확대`, async ({
    page,
  }) => {
    await visit(page, hash)
    if (hash === '#accounts') {
      const inputs = page.locator('.accountInputs')
      if (!(await inputs.evaluate((e: HTMLDetailsElement) => e.open)))
        await inputs.locator('summary').click()
      await page.locator('.accountNotes summary').click()
    }
    const audit = await new AxeBuilder({ page })
      .withRules(['label-content-name-mismatch', 'target-size'])
      .analyze()
    expect
      .soft(audit.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]))
      .toEqual([])
    // Controls that sit inside a label are activated through the whole label.
    const small = await page
      .locator('button, a:not(.skip), input:not([type=file]), select, summary')
      .evaluateAll((all) =>
        all
          .filter((e) => e.checkVisibility())
          .map((e) => (e.matches('[type=checkbox]') && e.closest('label')) || e)
          .filter((e) => e.getBoundingClientRect().height < 24)
          .map(
            (e) => e.getAttribute('aria-label') || e.textContent || e.tagName,
          ),
      )
    expect.soft(small).toEqual([])

    await page.evaluate(() => {
      const all = [...document.querySelectorAll<HTMLElement>('body *')]
      const sizes = all.map((e) => parseFloat(getComputedStyle(e).fontSize))
      all.forEach((e, i) =>
        e.style.setProperty('font-size', sizes[i] * 2 + 'px', 'important'),
      )
    })
    const collisions = await page.evaluate(() => {
      const labels = [
        ...document.querySelectorAll(
          '.names > span, .terms, .accountTitle > *, .plan > button:not(.edit), .thresholdPanel button',
        ),
      ]
        .filter((e) => e.checkVisibility())
        .map((e) => {
          const range = document.createRange()
          range.selectNodeContents(e)
          return { name: e.textContent, box: range.getBoundingClientRect() }
        })
      return labels.flatMap((a, i) =>
        labels
          .slice(i + 1)
          .filter(
            (b) =>
              Math.min(a.box.right, b.box.right) -
                Math.max(a.box.left, b.box.left) >
                2 &&
              Math.min(a.box.bottom, b.box.bottom) -
                Math.max(a.box.top, b.box.top) >
                4,
          )
          .map((b) => a.name + ' / ' + b.name),
      )
    })
    expect.soft(collisions).toEqual([])
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true)
  })
}
test('비중 입력칸은 테두리 안 어디를 눌러도 입력된다', async ({ page }) => {
  await visit(page, '')
  await page.locator('.edit').click()
  const input = page.getByLabel('TIGER 미국나스닥100 비중')
  expect((await input.boundingBox())!.height).toBeGreaterThanOrEqual(36)
})
