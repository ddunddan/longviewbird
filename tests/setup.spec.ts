import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

for (const [hash, sheet] of [
  ['', '투자 조건'],
  ['#daily', '일별 투자 조건'],
]) {
  test(`${sheet} 버튼은 글자로 보이고 스크롤해도 따라온다`, async ({
    page,
  }) => {
    await page.goto('/' + hash)
    await page.locator('.figure').waitFor()
    const button = page.getByRole('button', { name: '투자 조건 바꾸기' })
    const dialog = page.getByRole('dialog', { name: sheet, exact: true })
    await expect(button).toHaveCount(1)
    await expect(button).toBeInViewport({ ratio: 1 })
    const box = (await button.boundingBox())!
    expect(box.height).toBeGreaterThanOrEqual(44)
    // On a phone it is the widest control in its row.
    if (page.viewportSize()!.width < 720) expect(box.width).toBeGreaterThan(195)
    await button.click()
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(button).toBeFocused()

    await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
    const floating = page.locator('.setup.floating')
    await expect(floating).toBeInViewport({ ratio: 1 })
    // At the end of the page it must not cover the footer links.
    const top = (await floating.boundingBox())!.y
    for (const link of await page
      .locator('footer button, .feedbackLine button')
      .all()) {
      const b = (await link.boundingBox())!
      expect(b.y + b.height).toBeLessThanOrEqual(top)
    }
    const audit = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(audit.violations.map((v) => v.id)).toEqual([])
    await floating.click()
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(floating).toBeFocused()

    await page.evaluate(() => scrollTo(0, 0))
    await expect(floating).toHaveCount(0)
  })
}
