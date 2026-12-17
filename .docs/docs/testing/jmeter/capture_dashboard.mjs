// Screenshots of the JMeter HTML dashboard (docs/testing/jmeter/report) for the test document.
// Run from the repo root:  node docs/testing/jmeter/capture_dashboard.mjs
// Uses the Playwright that the frontend already installs.
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const require = createRequire(path.resolve(here, '../../../frontend/package.json'))
const { chromium } = require('playwright')

const report = path.join(here, 'report')
const images = path.join(here, 'images')
const shots = [
  ['index.html', '#apdexTable', '31_dashboard_apdex.png'],
  ['index.html', '#flot-requests-summary', '32_dashboard_requests_summary.png'],
  ['index.html', '#statisticsTable', '33_dashboard_statistics.png'],
  ['index.html', '#errorsTable', '34_dashboard_errors.png'],
  ['content/pages/OverTime.html', '#flotResponseTimesOverTime', '35_dashboard_response_times_over_time.png'],
  ['content/pages/OverTime.html', '#flotActiveThreadsOverTime', '36_dashboard_active_threads.png'],
  ['content/pages/Throughput.html', '#flotTransactionsPerSecond', '37_dashboard_transactions_per_second.png'],
  ['content/pages/ResponseTimes.html', '#flotResponseTimesPercentiles', '38_dashboard_response_time_percentiles.png'],
  ['content/pages/ResponseTimes.html', '#flotTimesVsThreads', '39_dashboard_time_vs_threads.png'],
]

// The installed Google Chrome works even when Playwright's own browser build is missing.
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1.5 })
for (const [file, selector, out] of shots) {
  await page.goto(pathToFileURL(path.join(report, file)).href, { waitUntil: 'load' })
  await page.waitForTimeout(1500)
  // Screenshot the whole dashboard panel (title + chart/table), not only the inner element.
  const panel = page.locator(selector).locator(`xpath=ancestor::div[contains(concat(' ', normalize-space(@class), ' '), ' panel ')][1]`)
  const target = (await panel.count()) ? panel.first() : page.locator(selector).first()
  if (!(await page.locator(selector).first().isVisible())) {
    // Some charts start folded; open them with their panel heading link.
    await target.locator('[data-toggle="collapse"]').first().click()
    await page.waitForTimeout(1500)
  }
  await target.scrollIntoViewIfNeeded()
  await target.screenshot({ path: path.join(images, out) })
  console.log('saved', out)
}
await browser.close()
