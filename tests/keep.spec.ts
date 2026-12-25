import { readFile } from 'node:fs/promises'
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

async function audit(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .withRules(['label-content-name-mismatch', 'target-size'])
    .analyze()
  expect(
    result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
  ).toEqual([])
}
async function edit(page: Page) {
  const inputs = page.locator('.accountInputs')
  if (!(await inputs.evaluate((e: HTMLDetailsElement) => e.open)))
    await inputs.locator('> summary').click()
}
const bar = (page: Page) => page.locator('.keepBar')
const saveButton = (page: Page) =>
  page.getByRole('button', { name: '계획 저장', exact: true })
const list = (page: Page) => page.locator('.savedNav')
const dialog = (page: Page) => page.getByRole('dialog')

test.beforeEach(({ page }) =>
  page.clock.setFixedTime(new Date('2026-12-24T12:00:00')),
)

test('네 화면의 계획을 저장하면 새로고침한 뒤에도 그대로 열린다', async ({
  page,
}, info) => {
  await page.goto('/#life')
  await edit(page)
  await page.getByLabel('집 마련 쓰는 돈').fill('12345')
  await expect(bar(page)).toContainText('새로고침하면 사라집니다')
  await saveButton(page).click()
  await expect(bar(page)).toContainText('인생 타임라인 1 저장했습니다')
  await page.goto('/#portfolio')
  await edit(page)
  await page.getByLabel('투자 기간').fill('25')
  await saveButton(page).click()
  await page.goto('/#pension')
  await edit(page)
  await page.getByLabel('매월 납입').fill('77')
  await saveButton(page).click()
  await page.goto('/#fire')
  await edit(page)
  await page.getByLabel('매달 쓸 돈').fill('321')
  await saveButton(page).click()
  await page.reload()
  await list(page).click()
  await expect(dialog(page).locator('.savedItem')).toHaveCount(4)
  await audit(page)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: `docs/saved-${info.project.name}.png` })
  for (const [name, hash, label, value] of [
    ['인생 타임라인 1', 'life', '집 마련 쓰는 돈', '12345'],
    ['포트폴리오 1', 'portfolio', '투자 기간', '25'],
    ['연금저축 1', 'pension', '매월 납입', '77'],
    ['경제적 자유 1', 'fire', '매달 쓸 돈', '321'],
  ]) {
    if (!(await dialog(page).isVisible())) await list(page).click()
    await dialog(page)
      .locator('.savedItem', { hasText: name })
      .getByRole('button')
      .first()
      .click()
    await expect(page).toHaveURL(new RegExp(`#${hash}$`))
    await expect(bar(page)).toContainText(`${name} 저장했습니다`)
    await edit(page)
    await expect(page.getByLabel(label)).toHaveValue(value)
  }
})

test('고친 계획을 덮어쓰거나 새로 저장하고, 예시로 돌아가면 연결을 끊는다', async ({
  page,
}) => {
  await page.goto('/#fire')
  await saveButton(page).click()
  await edit(page)
  const monthly = page.getByLabel('매월 투자')
  await monthly.fill('200')
  await expect(bar(page)).toContainText('바뀐 내용이 있습니다')
  await page.getByRole('button', { name: '덮어쓰기' }).click()
  await expect(bar(page)).toContainText('경제적 자유 1 저장했습니다')
  await monthly.fill('300')
  await page.getByRole('button', { name: '새로 저장' }).click()
  await expect(bar(page)).toContainText('경제적 자유 2 저장했습니다')
  await monthly.fill('')
  await expect(page.getByRole('button', { name: '덮어쓰기' })).toBeDisabled()
  await audit(page)
  await page.getByRole('button', { name: '예시로 초기화' }).click()
  await expect(saveButton(page)).toBeEnabled()
  await expect(page.getByRole('button', { name: '덮어쓰기' })).toHaveCount(0)
  await list(page).click()
  await expect(dialog(page)).toContainText('매월 200만원')
  await expect(dialog(page)).toContainText('매월 300만원')
})

test('이름을 바꾸고 지운 계획을 되돌린다', async ({ page }) => {
  await page.goto('/#life')
  await saveButton(page).click()
  await page.getByRole('button', { name: '저장한 조건 보기' }).click()
  const box = dialog(page)
  await box.getByRole('button', { name: '인생 타임라인 1 이름 바꾸기' }).click()
  await box.getByLabel('계획 이름').fill('우리 집 계획')
  await audit(page)
  await page.keyboard.press('Enter')
  await box.getByRole('button', { name: '우리 집 계획 삭제' }).click()
  await expect(box.locator('.savedItem')).toHaveCount(0)
  const undo = box.getByRole('button', { name: '되돌리기' })
  await expect(undo).toBeFocused()
  await undo.click()
  await expect(box.locator('.savedItem')).toContainText('우리 집 계획')
  await page.keyboard.press('Escape')
  await expect(bar(page)).toContainText('우리 집 계획 저장했습니다')
})

test('파일로 내보내 빈 브라우저에서 가져오고 다른 파일은 거절한다', async ({
  page,
  browser,
  baseURL,
}) => {
  await page.goto('/')
  await page.locator('.save').click()
  await page.goto('/#life')
  await saveButton(page).click()
  await list(page).click()
  const waiting = page.waitForEvent('download')
  await dialog(page).getByRole('button', { name: '파일로 내보내기' }).click()
  const file = await waiting
  expect(file.suggestedFilename()).toBe('longviewbird-saved-2026-12-24.json')
  const buffer = await readFile((await file.path())!)

  const context = await browser.newContext()
  const other = await context.newPage()
  await other.goto(baseURL + '/')
  await list(other).click()
  const picker = dialog(other).locator('input[type=file]')
  const json = (name: string, body: Buffer) => ({
    name,
    mimeType: 'application/json',
    buffer: body,
  })
  await picker.setInputFiles(json('other.json', Buffer.from('{"a":1}')))
  await expect(dialog(other).getByRole('alert')).toContainText(
    '저장 파일이 아닙니다',
  )
  // Closing the file picker without a choice leaves the list open.
  await picker.evaluate((e) =>
    e.dispatchEvent(new Event('cancel', { bubbles: true })),
  )
  await expect(dialog(other)).toBeVisible()
  await picker.setInputFiles(json('saved.json', buffer))
  await expect(dialog(other).getByRole('status')).toContainText(
    '2개를 가져왔습니다',
  )
  await expect(dialog(other).locator('.savedItem')).toHaveCount(2)
  await picker.setInputFiles(json('saved.json', buffer))
  await expect(dialog(other).getByRole('status')).toContainText(
    '이미 있는 2개는 건너뛰었습니다',
  )
  await other.reload()
  await expect(list(other)).toHaveAccessibleName('저장한 조건 2')
  await context.close()
})

test('다른 탭에서 저장한 계획을 지우지 않고, 저장소가 막히면 알린다', async ({
  page,
  context,
}) => {
  await page.goto('/#fire')
  const second = await context.newPage()
  await second.goto('/#pension')
  await saveButton(second).click()
  await expect(list(page)).toHaveAccessibleName('저장한 조건 1')
  await saveButton(page).click()
  await expect(list(second)).toHaveAccessibleName('저장한 조건 2')
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new Error('blocked')
    }
  })
  await edit(page)
  await page.getByLabel('매월 투자').fill('99')
  await page.getByRole('button', { name: '덮어쓰기' }).click()
  await expect(bar(page).getByRole('alert')).toContainText('저장소')
  await expect(bar(page)).toContainText('바뀐 내용이 있습니다')
})

test('경제적 자유에서 다시 이어도 넣어 둔 사건은 남는다', async ({ page }) => {
  await page.goto('/#fire')
  const next = page.getByRole('button', { name: '인생 타임라인으로 이어 보기' })
  await next.click()
  await edit(page)
  await page.getByLabel('인생 사건 추가').selectOption({ label: '자동차' })
  await page.getByRole('button', { name: '경제적 자유', exact: true }).click()
  await next.click()
  await expect(page.locator('.lifeLine')).toContainText('자동차')
})
