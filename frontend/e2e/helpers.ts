import { expect, type Locator, type Page } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

const AUDIT = path.resolve(process.cwd(), '../docs/audit')
const SHOTS = path.join(AUDIT, 'screenshots')
const COUNTER = path.join(AUDIT, '.counter')
const RESULTS = path.join(AUDIT, 'results.jsonl')
fs.mkdirSync(SHOTS, { recursive: true })

export interface Result {
  area: string
  name: string
  ok: boolean
  note: string
  shot?: string
}

let current = ''
export function setArea(area: string) {
  current = area
}

/** Saves a numbered screenshot (NN-name.png) and returns its file name. */
export async function shot(page: Page, name: string, fullPage = false): Promise<string> {
  const n = (fs.existsSync(COUNTER) ? Number(fs.readFileSync(COUNTER, 'utf8')) : 0) + 1
  fs.writeFileSync(COUNTER, String(n))
  const file = `${String(n).padStart(2, '0')}-${name}.png`
  await page.screenshot({ path: path.join(SHOTS, file), fullPage }).catch(() => {})
  return file
}

/** Runs one check. A failure is recorded (with a screenshot), never thrown. */
export async function check(page: Page, name: string, fn: () => Promise<string | void>, shotName?: string) {
  let r: Result
  try {
    const text = (await fn()) || ''
    const s = shotName ? await shot(page, shotName) : undefined
    r = { area: current, name, ok: true, note: text, shot: s }
  } catch (e) {
    const s = await shot(page, `FAIL-${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase().slice(0, 40)}`)
    r = { area: current, name, ok: false, note: String((e as Error).message).split('\n')[0].slice(0, 300), shot: s }
  }
  fs.appendFileSync(RESULTS, JSON.stringify(r) + '\n')
  console.log(`${r.ok ? 'PASS' : 'FAIL'} [${r.area}] ${name} ${r.ok ? '' : '- ' + r.note}`)
  return r.ok
}

export function note(area: string, name: string, text: string) {
  fs.appendFileSync(RESULTS, JSON.stringify({ area, name, ok: true, note: text, kind: 'note' }) + '\n')
}

/** Collects console errors and failed requests (status >= 400) for a page. */
export function watch(page: Page, label: () => string) {
  page.on('console', (m) => {
    if (m.type() === 'error') fs.appendFileSync(RESULTS, JSON.stringify({ kind: 'console', page: label(), text: m.text().slice(0, 300) }) + '\n')
  })
  page.on('pageerror', (e) => fs.appendFileSync(RESULTS, JSON.stringify({ kind: 'pageerror', page: label(), text: String(e).slice(0, 300) }) + '\n'))
  page.on('response', (r) => {
    if (r.status() >= 400 && /\/api\//.test(r.url())) {
      // A 400 on a write is the expected server validation of an empty save.
      const expected = r.status() === 400 && r.request().method() !== 'GET'
      fs.appendFileSync(RESULTS, JSON.stringify({ kind: expected ? 'http-expected' : 'http', page: label(), text: `${r.request().method()} ${new URL(r.url()).pathname} -> ${r.status()}` }) + '\n')
    }
  })
}

export async function login(page: Page) {
  await page.goto('/login')
  await page.getByLabel('Username').fill(process.env.MATRIX_USER ?? 'admin')
  await page.locator('input[type=password]').fill(process.env.MATRIX_PW ?? '')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL((u) => u.pathname === '/', { timeout: 20_000 })
}

const DIALOGS = '[role=dialog],[role=alertdialog]'
/** Every open dialog (FormModal is role=dialog, ConfirmDialog is role=alertdialog). */
export const dialogs = (page: Page) => page.locator(DIALOGS)
export const dialog = (page: Page) => dialogs(page).last()

export async function openConfigTab(page: Page, tab: string) {
  await page.goto('/configuration')
  await page.getByRole('navigation', { name: 'Configuration tabs' }).getByRole('link', { name: tab, exact: true }).click()
  await page.waitForTimeout(700)
}

/** The newest term is the one the app should be left on. */
export const NEWEST_TERM = { year: 'AY 2026-2027', semester: '1st Semester' }
export const ARCHIVED_TERM = { year: 'AY 2025-2026', semester: '2nd Semester' }

/** True when the workspace term selector currently shows the given term. */
export async function onTerm(page: Page, t: { year: string; semester: string }) {
  const b = page.getByRole('button', { name: /Workspace term/ }).first()
  await b.waitFor({ timeout: 15_000 })
  const txt = (await b.innerText()).replace(/\s+/g, ' ')
  return txt.includes(t.year) && txt.includes(t.semester)
}

/** Picks a term in the workspace selector by exact year + semester (never by loose text). */
export async function selectTerm(page: Page, t: { year: string; semester: string }) {
  if (await onTerm(page, t)) return
  await page.getByRole('button', { name: /Workspace term/ }).first().click()
  const list = page.getByRole('listbox', { name: 'Choose the workspace term' })
  await list.getByRole('option').filter({ hasText: t.year }).filter({ hasText: t.semester }).getByRole('button').click()
  const confirm = page.getByRole('alertdialog').getByRole('button', { name: 'Switch and archive' })
  if (await confirm.isVisible({ timeout: 1500 }).catch(() => false)) await confirm.click()
  await expect(page.getByRole('button', { name: /Workspace term/ }).first()).toContainText(t.year, { timeout: 10_000 })
}

/** Guard: leaves the global workspace on the newest term (PUT /api/workspace/term). */
export async function ensureNewestTerm(page: Page) {
  if (!page.url().startsWith('http') || /\/login/.test(page.url())) await page.goto('/')
  await selectTerm(page, NEWEST_TERM)
}

/**
 * Fills the empty, enabled fields of a dialog with plausible values. Overrides are by label.
 * With `only`, just the overridden labels are touched (use for edits so the existing key survives).
 */
export async function fillDialog(d: Locator, over: Record<string, string> = {}, opts: { only?: boolean } = {}) {
  if (!opts.only) {
    for (const label of ['Taught in all semester types', 'Teaches all levels', 'Can teach all subjects']) {
      const box = d.getByLabel(label)
      if ((await box.count()) && !(await box.first().isChecked().catch(() => true))) await box.first().check({ force: true }).catch(() => {})
    }
  }
  const fields = d.locator('input:not([type=hidden]):not([type=checkbox]):not([type=file]):not([role=searchbox]), select, textarea')
  const n = await fields.count()
  let times = 0
  for (let i = 0; i < n; i++) {
    const f = fields.nth(i)
    if (!(await f.isEnabled())) continue
    const id = await f.getAttribute('id')
    const label = id ? ((await d.locator(`label[for="${id}"]`).first().innerText().catch(() => '')) || '').replace(/\*/g, '').trim() : ''
    const v = over[label]
    if (opts.only && v === undefined) continue
    const tag = await f.evaluate((e) => e.tagName)
    const type = (await f.getAttribute('type')) || ''
    if (tag === 'SELECT') {
      if (v) await f.selectOption({ label: v })
      else {
        const opts2 = await f.locator('option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value).filter(Boolean))
        if (opts2.length) await f.selectOption(opts2[0])
      }
    } else if (type === 'time') {
      // distinct values with the end after the start: 06:00 then 07:00
      await f.fill(v ?? (times++ % 2 === 0 ? '06:00' : '07:00'))
    } else if (type === 'number') {
      if (v !== undefined) await f.fill(v)
      else {
        const min = await f.getAttribute('min')
        const max = await f.getAttribute('max')
        let num = max !== null && Number(max) < 12 ? 2 : 12
        if (max !== null) num = Math.min(num, Number(max))
        if (min !== null) num = Math.max(num, Number(min))
        await f.fill(String(num))
      }
    } else if (type === 'date') await f.fill(v ?? '2026-08-10')
    else await f.fill(v ?? 'QA test')
  }
}

/** Text of the NEWEST toast (Toast.tsx appends new ones at the bottom). */
export async function expectToast(page: Page, re?: RegExp) {
  const t = page.locator('[role=status], [role=alert]').filter({ hasText: re ?? /./ }).last()
  await expect(t).toBeVisible({ timeout: 8000 })
  return (await t.innerText()).replace(/\s+/g, ' ')
}
