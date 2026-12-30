import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  reporter: 'list',
  webServer: {
    command: 'npm run dev',
    url: 'http://127.0.0.1:4180/',
    reuseExistingServer: !process.env.CI,
  },
  use: {
    baseURL: 'http://127.0.0.1:4180/',
    // Amounts are read at once. tests/rolling.spec.ts covers the movement.
    contextOptions: { reducedMotion: 'reduce' },
    // Returning visitors. tests/welcome.spec.ts covers the first visit.
    storageState: {
      cookies: [],
      origins: [
        {
          origin: 'http://127.0.0.1:4180',
          localStorage: [{ name: 'longviewbird:welcome:1', value: 'seen' }],
        },
      ],
    },
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 1000 } } },
    {
      name: 'mobile',
      use: {
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      },
    },
  ],
})
