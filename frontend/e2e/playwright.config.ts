import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from '@playwright/test'

// Functional UI audit. Chrome is the installed browser (no `playwright install`).
function resolveBaseUrl(): string {
  if (process.env.E2E_BASE_URL) return process.env.E2E_BASE_URL
  const envPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.env')
  if (fs.existsSync(envPath)) {
    const match = fs.readFileSync(envPath, 'utf8').match(/^\s*PORT\s*=\s*(\d+)/m)
    if (match) return `http://127.0.0.1:${match[1]}`
  }
  return 'http://127.0.0.1:5173'
}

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
    baseURL: resolveBaseUrl(),
    channel: 'chrome',
    headless: true,
    viewport: { width: 1440, height: 900 },
    screenshot: 'off',
    actionTimeout: 8000,
    navigationTimeout: 20000,
  },
})
