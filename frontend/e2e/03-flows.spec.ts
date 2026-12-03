import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { ARCHIVED_TERM, NEWEST_TERM, check, dialog, dialogs, ensureNewestTerm, login, note, openConfigTab, selectTerm, setArea, shot, watch } from './helpers'

test('generate, problems, timetable, archives, terms, tesda, upload, security', async ({ page }) => {
  let where = 'generate'
  watch(page, () => where)
  await login(page)
  await ensureNewestTerm(page) // start-of-suite guard
  try {

  if (!process.env.SKIP_GEN) {
  setArea('Generate')
  await page.goto('/generate')
  // First run shows "Generate Master Schedule"; once a schedule exists the same action reads "Re-Generate".
  const generateButton = page.getByRole('button', { name: /^(Generate Master Schedule|Re-Generate)$/ }).first()
  await check(page, 'generate page loads', async () => { await expect(generateButton).toBeVisible() }, 'generate-before')
  await check(page, 'run Generate Master Schedule on simulated data', async () => {
    const t0 = Date.now()
    await generateButton.click()
    await page.waitForTimeout(800)
    await shot(page, 'generate-running')
    const confirm = dialogs(page).getByRole('button', { name: /Generate|Confirm|Overwrite|Continue/ }).last()
    if (await confirm.count()) await confirm.click()
    await expect(page.getByText(/Generation complete/).first()).toBeVisible({ timeout: 240_000 })
    // wait until the page shows a result (a grid, a summary or problems)
    await page.waitForFunction(() => !/Generating|Checking|Building/i.test(document.body.innerText) && !/No schedule yet/i.test(document.body.innerText), null, { timeout: 240_000 })
    const secs = ((Date.now() - t0) / 1000).toFixed(1)
    const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 700)
    fs.appendFileSync(path.resolve(process.cwd(), '../docs/audit/results.jsonl'), JSON.stringify({ kind: 'generate', secs, text }) + '\n')
    return `took ${secs}s; ${text.slice(0, 300)}`
  }, 'generate-result')
  await check(page, 'generate result full page (timetable/grid)', async () => {}, 'generate-result-scrolled')
  await page.screenshot({ path: path.resolve(process.cwd(), '../docs/audit/screenshots/generate-fullpage.png'), fullPage: true })

  setArea('Timetable views')
  await check(page, 'timetable view selectors respond', async () => {
    const selects = page.locator('main select')
    const n = await selects.count()
    let changed = 0
    for (let i = 0; i < Math.min(n, 4); i++) {
      const opts = await selects.nth(i).locator('option').evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value).filter(Boolean))
      if (opts.length > 1) { await selects.nth(i).selectOption(opts[1]); await page.waitForTimeout(600); changed++ }
    }
    const tabs = page.locator('main [role=tab], main [role=tablist] button')
    const tn = await tabs.count()
    for (let i = 0; i < Math.min(tn, 4); i++) { await tabs.nth(i).click().catch(() => {}); await page.waitForTimeout(500) }
    return `${n} selects (${changed} changed), ${tn} tabs`
  }, 'timetable-view')

  }
  setArea('Problems')
  where = 'problems'
  await page.goto('/problems')
  await page.waitForTimeout(1500)
  await check(page, 'problem reports page loads after generate', async () => {
    const t = (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 500)
    fs.appendFileSync(path.resolve(process.cwd(), '../docs/audit/results.jsonl'), JSON.stringify({ kind: 'problems', text: t }) + '\n')
    return t.slice(0, 300)
  }, 'problems-page')
  await check(page, 'problem filters work', async () => {
    const selects = page.locator('main select')
    const n = await selects.count()
    for (let i = 0; i < n; i++) {
      const opts = await selects.nth(i).locator('option').evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value).filter(Boolean))
      if (opts.length) { await selects.nth(i).selectOption(opts[0]); await page.waitForTimeout(500) }
    }
    return `${n} filters`
  }, 'problems-filtered')
  await check(page, 'open Resolve by hand on the first problem, then Cancel', async () => {
    // aria-labels look like "Resolve ACT-115 ACT11A"
    const b = page.getByRole('button', { name: /^Resolve \S/ }).first()
    if (!(await b.count())) return 'no open problems, nothing to resolve'
    await b.click()
    await expect(dialog(page)).toBeVisible()
    await shot(page, 'problems-resolve-dialog')
    await dialog(page).getByRole('button', { name: 'Cancel' }).click()
    await expect(dialogs(page)).toHaveCount(0)
  })

  setArea('Archives')
  where = 'archives'
  await page.goto('/archives')
  await page.waitForTimeout(1200)
  await check(page, 'archives page with schedule and export card', async () => { await expect(page.getByText('Terms').first()).toBeVisible() }, 'archives-after-generate')
  await check(page, 'view archived term then back', async () => {
    // View makes that term the global workspace term (PUT /api/workspace/term); switch back below.
    await page.getByRole('button', { name: `View ${ARCHIVED_TERM.year} \u00b7 ${ARCHIVED_TERM.semester}`, exact: true }).click()
    await page.waitForTimeout(800)
  }, 'archives-view-archived')
  await check(page, 'back to the newest term', async () => {
    await page.goto('/')
    await selectTerm(page, NEWEST_TERM)
  })

  setArea('Terms')
  where = 'terms'
  await openConfigTab(page, 'Semester / Terms')
  await check(page, 'Add term: empty submit validation', async () => {
    await page.getByRole('button', { name: 'Add term' }).click()
    await dialog(page).getByRole('button', { name: 'Save' }).click()
    await page.waitForTimeout(400)
    expect(await dialog(page).innerText()).toMatch(/enter|choose|required/i)
  }, 'terms-add-validation')
  await check(page, 'Add term: invalid year format rejected', async () => {
    await dialog(page).getByLabel(/Academic year/).fill('abcd')
    await dialog(page).getByRole('button', { name: 'Save' }).click()
    await page.waitForTimeout(500)
    await expect(dialog(page)).toBeVisible()
    expect(await dialog(page).innerText()).toMatch(/year|format|20\d\d/i)
  }, 'terms-add-invalid-year')
  await check(page, 'Add term: Cancel (never saved: it would archive the active term)', async () => {
    await dialog(page).getByRole('button', { name: 'Cancel' }).click()
    await expect(dialogs(page)).toHaveCount(0)
  })
  await check(page, 'Edit active term dialog opens and cancels', async () => {
    await page.getByRole('button', { name: /^Edit AY/, disabled: false }).first().click()
    await expect(dialog(page)).toBeVisible()
    await shot(page, 'terms-edit-dialog')
    await dialog(page).getByRole('button', { name: 'Cancel' }).click()
  })
  await check(page, 'Semester types sub-view: add validation then cancel', async () => {
    await page.getByRole('link', { name: 'Semester types' }).click()
    await page.waitForTimeout(600)
    await shot(page, 'semester-types-list')
    await page.getByRole('button', { name: /^Add/ }).first().click()
    await dialog(page).getByRole('button', { name: 'Save' }).click()
    await page.waitForTimeout(400)
    expect(await dialog(page).innerText()).toMatch(/enter|choose|required/i)
    await shot(page, 'semester-types-validation')
    await dialog(page).getByRole('button', { name: 'Cancel' }).click()
  })

  setArea('TESDA placement')
  where = 'tesda'
  await check(page, 'TESDA batches sub-view loads', async () => {
    await openConfigTab(page, 'Semester / Terms')
    await page.getByRole('link', { name: 'TESDA batches' }).click()
    await page.waitForTimeout(800)
  }, 'tesda-batches')
  await check(page, 'TESDA add batch: validation then cancel', async () => {
    await page.getByRole('button', { name: 'Add batch' }).click()
    await dialog(page).getByRole('button', { name: 'Save' }).click() // a 400 is expected here
    await page.waitForTimeout(400)
    expect(await dialog(page).innerText()).toMatch(/enter|choose|required|select/i)
    await shot(page, 'tesda-add-validation')
    await dialog(page).getByRole('button', { name: 'Cancel' }).click()
  })

  setArea('Courses and blocks')
  where = 'blocks'
  await check(page, 'Blocks sub-view: add block validation then cancel', async () => {
    await openConfigTab(page, 'Courses & Blocks')
    await page.getByRole('link', { name: 'All blocks' }).click()
    await page.waitForTimeout(900)
    await shot(page, 'blocks-list')
    await page.getByRole('button', { name: 'Add block' }).click()
    await dialog(page).getByRole('button', { name: 'Save' }).click()
    await page.waitForTimeout(400)
    expect(await dialog(page).innerText()).toMatch(/enter|choose|required|select/i)
    await shot(page, 'blocks-add-validation')
    await dialog(page).getByRole('button', { name: 'Cancel' }).click()
  })

  setArea('Rooms priority rules')
  await check(page, 'Room priority rules sub-view opens', async () => {
    await openConfigTab(page, 'Rooms')
    await page.getByRole('link', { name: 'Priority rules' }).click()
    await page.waitForTimeout(700)
  }, 'rooms-priority-rules')

  setArea('Bulk upload')
  where = 'bulk-upload'
  fs.mkdirSync(path.resolve(process.cwd(), 'e2e', 'fixtures'), { recursive: true })
  fs.writeFileSync(path.resolve(process.cwd(), 'e2e', 'fixtures/qa-notes.txt'), 'not a csv')
  fs.writeFileSync(path.resolve(process.cwd(), 'e2e', 'fixtures/qa-faculty.csv'), 'name,department,employment_type\nQA Upload One,General Education Department,Part-Time\n,,\n')
  await check(page, 'Faculty bulk upload view opens', async () => {
    await openConfigTab(page, 'Faculties')
    await page.getByRole('link', { name: /Bulk upload/ }).or(page.getByRole('button', { name: /Bulk upload/ })).first().click()
    await page.waitForTimeout(800)
  }, 'bulk-upload-faculty')
  // Import asks CSV or Excel first, then opens the file dialog (drag and drop or choose).
  await check(page, 'non-CSV file rejected', async () => {
    await page.getByRole('button', { name: 'Import', exact: true }).click()
    await page.getByRole('button', { name: /^CSV/ }).click()
    await page.locator('input[type=file]').setInputFiles(path.resolve(process.cwd(), 'e2e', 'fixtures/qa-notes.txt'))
    await expect(page.getByText(/is not a CSV file/)).toBeVisible()
  }, 'bulk-upload-bad-file')
  await check(page, 'CSV loads into the staging table (not saved)', async () => {
    await page.locator('input[type=file]').setInputFiles(path.resolve(process.cwd(), 'e2e', 'fixtures/qa-faculty.csv'))
    await page.getByRole('dialog').getByRole('button', { name: /^Import/ }).click()
    await page.waitForTimeout(1000)
  }, 'bulk-upload-staging')
  await check(page, 'cancel upload asks for confirmation', async () => {
    await page.getByRole('button', { name: 'Cancel upload' }).click()
    const ad = page.getByRole('alertdialog', { name: 'Cancel this upload?' })
    await expect(ad).toBeVisible()
    await shot(page, 'bulk-upload-cancel-confirm')
    await ad.getByRole('button', { name: 'Cancel', exact: true }).click() // keeps the staged rows
    await expect(ad).toHaveCount(0)
    await page.getByRole('button', { name: 'Cancel upload' }).click()
    await ad.getByRole('button', { name: 'Discard rows' }).click()
    await expect(ad).toHaveCount(0)
  })
  await check(page, 'Curriculum upload view opens', async () => {
    await openConfigTab(page, 'Subjects & Units')
    await page.getByRole('link', { name: /Bulk upload/ }).or(page.getByRole('button', { name: /Bulk upload/ })).first().click()
    await page.waitForTimeout(800)
  }, 'bulk-upload-curriculum')

  setArea('Settings')
  where = 'settings'
  await check(page, 'settings page loads (view only, nothing changed)', async () => {
    await page.goto('/settings')
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Security questions' })).toBeVisible()
    await page.waitForTimeout(800)
  }, 'settings-page')
  note('Settings', 'edit questions, change password, save profile', 'NOT TESTED: must not change the admin account.')
  } finally {
    await ensureNewestTerm(page).catch(() => {}) // end-of-suite guard
  }
})

test('mobile 375x812: drawer, Escape, focus return', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, baseURL: 'http://127.0.0.1:5173' })
  const page = await ctx.newPage()
  watch(page, () => 'mobile')
  setArea('Mobile 375x812')
  await login(page)
  await check(page, 'dashboard fits without horizontal scroll', async () => {
    const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(o).toBeLessThanOrEqual(1)
  }, 'mobile-dashboard')
  const menu = page.getByRole('button', { name: /menu|navigation/i }).first()
  await check(page, 'hamburger opens drawer', async () => {
    await menu.click()
    await page.waitForTimeout(500)
    await expect(page.getByRole('link', { name: 'Configuration' }).first()).toBeVisible()
  }, 'mobile-drawer-open')
  await check(page, 'Escape closes drawer and focus returns to the menu button', async () => {
    await page.keyboard.press('Escape')
    await page.waitForTimeout(500)
    await expect(menu).toBeFocused()
  }, 'mobile-drawer-closed-escape')
  await check(page, 'drawer link navigates and closes', async () => {
    await menu.click()
    await page.getByRole('link', { name: 'Generate Schedule' }).first().click()
    await expect(page).toHaveURL(/generate/)
  }, 'mobile-generate')
  for (const [p, n] of [['/configuration', 'mobile-configuration'], ['/problems', 'mobile-problems'], ['/archives', 'mobile-archives']] as const) {
    await check(page, `${p} has no horizontal overflow`, async () => {
      await page.goto(p)
      await page.waitForTimeout(1000)
      const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(o).toBeLessThanOrEqual(1)
    }, n)
  }
  await ctx.close()
})
