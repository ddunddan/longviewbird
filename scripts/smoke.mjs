// Check a running public static build with a fresh browser and built-in examples.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const widths = [320, 390, 1440]
const routes = [
  {
    name: 'comparison',
    hash: '#risk',
    figure: '.cmpRow strong',
    label: '가상 주가',
  },
  {
    name: 'accounts',
    hash: '#accounts',
    figure: '.accountBalance',
    label: '가상 일시납',
  },
  {
    name: 'portfolio',
    hash: '#portfolio',
    figure: '.folioTop li > b',
    label: '직접 정한 수익률',
  },
  {
    name: 'fire',
    hash: '#fire',
    figure: '.pensionMonthly',
    label: '직접 정한 수익률',
  },
  {
    name: 'life',
    hash: '#life',
    figure: '.pensionMonthly',
    label: '직접 정한 수익률',
  },
  {
    name: 'split',
    hash: '#split',
    figure: '.folioTop li > b',
    label: '직접 정한 수익률',
  },
  {
    name: 'harvest',
    hash: '#harvest',
    figure: '.pensionMonthly',
    label: '직접 정한 수익률',
  },
  {
    name: 'goal',
    hash: '#goal',
    figure: '.pensionMonthly',
    label: '직접 정한 수익률',
  },
  {
    name: 'dividend',
    hash: '#dividend',
    figure: '.pensionMonthly',
    label: '직접 정한 수익률',
  },
  {
    name: 'pension',
    hash: '#pension',
    figure: '.pensionMonthly',
    label: '직접 정한 수익률',
  },
  { name: 'home', hash: '', figure: '.figure', label: '가상 데이터' },
  {
    name: 'daily',
    hash: '#daily',
    figure: '.daily .figure',
    label: '가상 주가',
  },
  {
    name: 'risk',
    hash: '#risk',
    figure: '.riskView .figure',
    label: '가상 주가',
  },
  {
    name: 'themes',
    hash: '#themes/semiconductor',
    figure: '.themePicker small',
    label: '실시간 시세는 제공하지 않습니다',
  },
]
const forbiddenPaths = [
  '/.env',
  '/api/v1/quotes',
  '/quotes/worker.ts',
  '/quotes/provider.ts',
  '/.git/config',
  '/private-market',
  '/private/market.json',
  '/data/history/manifest.json',
  '/history-data.js',
]
const timeout = 20000

function targetOrigin(value) {
  const url = new URL(value)
  const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
  assert.ok(
    (url.protocol === 'https:' || (url.protocol === 'http:' && loopback)) &&
      !(loopback && url.port === '4181') &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      url.pathname === '/',
    'Provide an HTTPS site or HTTP loopback origin. The private preview is excluded.',
  )
  return url.origin
}

function verifyPageHeaders(headers) {
  assert.match(
    headers['content-type'] ?? '',
    /^text\/html\b/i,
    'Expected an HTML response.',
  )
  assert.equal(
    headers['x-content-type-options'],
    'nosniff',
    'Missing nosniff header.',
  )
  assert.equal(
    headers['referrer-policy'],
    'no-referrer',
    'Missing no-referrer policy.',
  )
  const csp = new Map(
    (headers['content-security-policy'] ?? '')
      .split(';')
      .map((part) => part.trim().split(/\s+/))
      .map(([directive, ...values]) => [directive, values.join(' ')]),
  )
  for (const [directive, value] of Object.entries({
    'default-src': "'self'",
    'script-src': "'self'",
    'frame-ancestors': "'none'",
    'object-src': "'none'",
    'base-uri': "'none'",
  })) {
    assert.equal(csp.get(directive), value, `Unexpected CSP ${directive}.`)
  }
}

function publicPath(path) {
  return (
    ['/', '/mark.svg', '/h10-krw.json'].includes(path) ||
    /^\/assets\/[\w.-]+\.(js|css|woff2)$/.test(path)
  )
}

async function verifyForbiddenPaths(origin) {
  for (const path of forbiddenPaths) {
    // Verify the status without downloading any possible sensitive content.
    const response = await fetch(new URL(path, origin), {
      method: 'HEAD',
      redirect: 'manual',
      signal: AbortSignal.timeout(timeout),
    })
    assert.ok(
      [403, 404, 410].includes(response.status),
      `Unexpected status for ${path}.`,
    )
  }
}

async function verifyRoute(context, origin, route) {
  const page = await context.newPage()
  const responses = []
  let blocked = 0
  let consoleErrors = 0
  let pageErrors = 0
  let failedRequests = 0
  try {
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors++
    })
    page.on('pageerror', () => pageErrors++)
    page.on('requestfailed', () => failedRequests++)
    page.on('response', (response) => responses.push(response))
    await page.addInitScript(() => {
      window.longviewbirdSmokeViolations = 0
      window.addEventListener('securitypolicyviolation', () => {
        window.longviewbirdSmokeViolations++
      })
    })
    await page.route('**/*', async (interception) => {
      const request = interception.request()
      const url = new URL(request.url())
      if (
        url.origin !== origin ||
        request.method() !== 'GET' ||
        !publicPath(url.pathname)
      ) {
        blocked++
        await interception.abort()
        return
      }
      // The browser may not invoke the route handler again on a redirect.
      // Fetch a single response so a redirect cannot leave the checked origin.
      try {
        const response = await interception.fetch({ maxRedirects: 0, timeout })
        try {
          if (response.status() >= 300 && response.status() < 400) {
            blocked++
            await interception.abort()
          } else {
            await interception.fulfill({ response })
          }
        } finally {
          await response.dispose()
        }
      } catch {
        await interception.abort().catch(() => {})
      }
    })

    const navigation = await page.goto(origin + '/' + route.hash, {
      waitUntil: 'load',
      timeout,
    })
    assert.ok(navigation?.ok(), 'Navigation failed.')
    assert.equal(
      new URL(page.url()).origin,
      origin,
      'Unexpected navigation origin.',
    )
    verifyPageHeaders(await navigation.allHeaders())
    if (route.name === 'home') {
      // A new visitor meets the questions first.
      await page
        .getByRole('button', { name: '바로 둘러보기' })
        .click({ timeout })
    }
    if (route.name === 'comparison') {
      await page.getByRole('button', { name: '종목 비교' }).click({ timeout })
      await page.locator('.cmpPlot').waitFor({ state: 'visible', timeout })
    }
    const figure = page.locator(route.figure).first()
    await figure.waitFor({ state: 'visible', timeout })
    assert.match(
      await figure.innerText(),
      /\d/,
      'Calculated figure is missing.',
    )
    await page.waitForFunction(() => document.fonts.status === 'loaded', null, {
      timeout,
    })

    assert.equal(
      await page.locator('.brand').getAttribute('aria-label'),
      'Longviewbird',
    )
    assert.ok((await page.title()).includes('Longviewbird'))
    // The production CSS minifier may reorder a `font` shorthand after
    // longhands and silently reset tabular figures, so check the built output.
    assert.match(
      await figure.evaluate(
        (node) => getComputedStyle(node).fontVariantNumeric,
      ),
      /tabular-nums/,
      'Figures must use tabular numerals.',
    )

    if (route.name === 'goal') {
      // The picture is drawn in the browser under the production headers.
      await page.getByRole('button', { name: '결과 공유' }).click({ timeout })
      await page
        .getByRole('button', { name: '이미지 저장', disabled: false })
        .waitFor({ state: 'visible', timeout })
      const answer = await figure.innerText()
      const card = page.getByRole('dialog').getByRole('img')
      assert.ok(
        (await card.getAttribute('aria-label'))?.includes(answer) &&
          (await card.evaluate((node) => node.width === 1080)),
        'The shared picture does not match the page.',
      )
      await page.keyboard.press('Escape')
    }

    const inspection = await page.evaluate(
      (label) => ({
        example: document.body.innerText.includes(label),
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        violations: window.longviewbirdSmokeViolations,
        alert: [...document.querySelectorAll('[role="alert"]')].some(
          (node) => node.getClientRects().length,
        ),
      }),
      route.label,
    )
    assert.ok(inspection.example, 'Expected visible sample-data label.')
    assert.equal(
      inspection.overflow,
      false,
      'The page has horizontal overflow.',
    )
    assert.equal(inspection.alert, false, 'The page shows an error alert.')

    // The theme catalog is editorial content and does not need exchange rates.
    if (
      ![
        'home',
        'themes',
        'accounts',
        'pension',
        'split',
        'harvest',
        'goal',
        'dividend',
        'fire',
        'life',
        'portfolio',
      ].includes(route.name)
    ) {
      const fx = responses.find(
        (res) => new URL(res.url()).pathname === '/h10-krw.json',
      )
      assert.ok(fx?.ok(), 'The H.10 snapshot did not load.')
      const snapshot = await fx.json()
      assert.ok(
        snapshot.source?.includes('H.10') &&
          snapshot.unit === 'KRW per USD' &&
          !snapshot.instruments &&
          Number(snapshot.fx?.[snapshot.last]) > 0,
        'The H.10 snapshot lacks provenance or an observed rate.',
      )
    }
    if (route.name === 'daily') {
      assert.ok(
        page.workers().some((worker) => {
          const url = new URL(worker.url())
          return (
            url.origin === origin &&
            /^\/assets\/daily\.worker-[\w-]+\.js$/.test(url.pathname)
          )
        }),
        'The production backtest worker did not start.',
      )
    }
    const script = responses.find((res) =>
      /^\/assets\/index-[\w-]+\.js$/.test(new URL(res.url()).pathname),
    )
    assert.ok(script?.ok(), 'The production bundle did not load.')
    assert.match(
      (await script.allHeaders())['cache-control'] ?? '',
      /\bimmutable\b/,
      'Hashed assets must be immutable.',
    )
    assert.ok(
      responses.every((res) => res.status() < 400),
      'A public asset failed to load.',
    )
    assert.equal(
      inspection.violations +
        blocked +
        consoleErrors +
        pageErrors +
        failedRequests,
      0,
      'Found a browser error or blocked request.',
    )
  } finally {
    await page.close()
  }
}

async function main() {
  assert.ok(
    process.argv.length === 3,
    'Usage: node scripts/smoke.mjs http://127.0.0.1:4182',
  )
  const origin = targetOrigin(process.argv[2])
  await verifyForbiddenPaths(origin)
  const browser = await chromium.launch()
  let passed = 0
  const failures = []
  try {
    for (const width of widths) {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        isMobile: width < 500,
        hasTouch: width < 500,
        serviceWorkers: 'block',
      })
      try {
        for (const route of routes) {
          try {
            await verifyRoute(context, origin, route)
            passed++
          } catch (error) {
            const detail =
              error instanceof assert.AssertionError
                ? error.message
                : 'Navigation, asset or rendering check did not complete.'
            failures.push(`${width}px ${route.name} — ${detail}`)
          }
        }
      } finally {
        await context.close()
      }
    }
  } finally {
    await browser.close()
  }
  console.log(
    `Production smoke: ${passed}/${widths.length * routes.length} browser checks, ${forbiddenPaths.length}/${forbiddenPaths.length} private-path probes.`,
  )
  if (failures.length) {
    console.error(failures.join('\n'))
    process.exitCode = 1
  }
}

main().catch((error) => {
  console.error(
    error instanceof assert.AssertionError
      ? `Production smoke failed. ${error.message}`
      : 'Production smoke failed. Check the site connection and Chromium installation.',
  )
  process.exitCode = 1
})
