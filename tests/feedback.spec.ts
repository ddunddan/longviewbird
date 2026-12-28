import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { readFileSync } from 'node:fs'

const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
const release = 'v' + version.replace(/\.0$/, '')

test('화면마다 의견을 쓰고, 넣은 금액 없이 복사한다', async ({
  page,
  context,
}, info) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'share', { value: undefined }),
  )
  for (const [hash, name] of [
    ['', '투자 시뮬레이터'],
    ['#daily', '일별 분석'],
    ['#risk', '하락 분석'],
    ['#themes', '테마 탐색'],
    ['#portfolio', '포트폴리오 비교'],
    ['#goal', '1억 모으기'],
    ['#accounts', '일시납 계좌 비교'],
  ]) {
    await page.goto('/' + hash)
    await page.reload()
    await page.locator('main').waitFor()
    await page.getByRole('button', { name: '의견 보내기' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(1)
    await expect(page.getByRole('dialog')).toContainText(
      `${name} · ${release} · `,
    )
  }
  const dialog = page.getByRole('dialog', { name: '의견 보내기' })
  const copy = dialog.getByRole('button', { name: '내용 복사' })
  await expect(copy).toBeDisabled()
  await dialog.getByLabel('숫자가 이상해요').check()
  await dialog.getByLabel('내용', { exact: true }).fill('세금이 두 번 보여요')
  // Closing the sheet to look at the screen keeps what was written.
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '의견 보내기' }).click()
  await expect(dialog.getByLabel('내용', { exact: true })).toHaveValue(
    '세금이 두 번 보여요',
  )
  await expect(dialog.getByLabel('숫자가 이상해요')).toBeChecked()
  const audit = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(audit.violations.map((v) => v.id)).toEqual([])
  await copy.click()
  await expect(dialog.getByRole('status')).toContainText('복사했습니다')
  const { width, height } = page.viewportSize()!
  const text = await page.evaluate(() => navigator.clipboard.readText())
  expect(text).toMatch(
    new RegExp(
      `^\\[롱뷰버드 의견\\] 숫자가 이상해요\\n세금이 두 번 보여요\\n\\n` +
        `일시납 계좌 비교 · ${release} · [^·\\n]+ · [^·\\n]+ · ${width}×${height}$`,
    ),
  )
  await page.screenshot({
    path: info.outputPath('feedback.png'),
  })
})

test('다른 앱으로 보내고, 복사가 막히면 직접 고를 수 있다', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', {
      value: async (data: ShareData) => {
        document.documentElement.dataset.sent = data.text
      },
    })
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: () => Promise.reject(new Error('blocked')) },
    })
  })
  await page.goto('/#goal')
  await page.getByRole('button', { name: '공개 베타 안내' }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: '의견 보내기' })
    .click()
  const dialog = page.getByRole('dialog', { name: '의견 보내기' })
  await dialog.getByLabel('내용', { exact: true }).fill('버튼을 못 찾았어요')
  await dialog.getByRole('button', { name: '앱으로 보내기' }).click()
  await expect(page.locator('html')).toHaveAttribute(
    'data-sent',
    /막혔어요\n버튼을 못 찾았어요\n\n1억 모으기 · /,
  )
  await dialog.getByRole('button', { name: '내용 복사' }).click()
  await expect(dialog.getByLabel('보낼 내용')).toHaveValue(/버튼을 못 찾았어요/)
})

test('일별 분석에서도 안내 창이 하나씩만 열린다', async ({ page }) => {
  await page.goto('/#daily')
  await page.locator('.daily .figure').waitFor()
  await page.getByRole('button', { name: '공개 베타 안내' }).click()
  await page.getByRole('button', { name: '많이 찾는 질문부터 보기' }).click()
  await expect(page.locator('dialog')).toHaveCount(1)
  await expect(
    page.getByRole('dialog', { name: '무엇이 궁금하세요?' }),
  ).toBeVisible()
})

test('링크 미리보기 그림과 홈 화면 아이콘이 있다', async ({ page }) => {
  await page.goto('/')
  const image = await page
    .locator('meta[property="og:image"]')
    .getAttribute('content')
  const icon = await page
    .locator('link[rel="apple-touch-icon"]')
    .getAttribute('href')
  for (const [path, width, height] of [
    [new URL(image!).pathname, 1200, 630],
    [icon!, 180, 180],
  ] as const) {
    const size = await page.evaluate(async (src) => {
      const img = new Image()
      img.src = src
      await img.decode()
      return [img.naturalWidth, img.naturalHeight]
    }, path)
    expect(size).toEqual([width, height])
  }
})
