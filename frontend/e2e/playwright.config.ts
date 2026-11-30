import { defineConfig } from '@playwright/test'

// Functional UI audit. Chrome is the installed browser (no `playwright install`).


export default defineConfig({
  testDir: '.',
  testMatch: /.*\.spec\.ts/,
  outputDir: '../node_modules/.cache/e2e-results',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 480_000,
  expect: { timeout: 5000 },
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:5173',
    channel: 'chrome',
    headless: true,
    viewport: { width: 1440, height: 900 },
    screenshot: 'off',
    actionTimeout: 8000,
    navigationTimeout: 20000,
  },
})
