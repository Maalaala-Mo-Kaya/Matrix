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
    if (r.status() >= 400 && /\/api\//.test(r.url()))
      fs.appendFileSync(RESULTS, JSON.stringify({ kind: 'http', page: label(), text: `${r.request().method()} ${new URL(r.url()).pathname} -> ${r.status()}` }) + '\n')
  })
}

export async function login(page: Page) {
  await page.goto('/login')
  await page.locator('input[type=password]').fill(process.env.MATRIX_PW ?? '')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL((u) => u.pathname === '/', { timeout: 20_000 })
}

export const dialog = (page: Page) => page.locator('[role=dialog]').last()

export async function openConfigTab(page: Page, tab: string) {
  await page.goto('/configuration')
  await page.getByText(tab, { exact: true }).first().click()
  await page.waitForTimeout(700)
}

/** Fills every empty field in a dialog with plausible values. Overrides are by label. */
export async function fillDialog(d: Locator, over: Record<string, string> = {}) {
  const fields = d.locator('input:not([type=hidden]):not([type=checkbox]):not([type=file]), select, textarea')
  const n = await fields.count()
  for (let i = 0; i < n; i++) {
    const f = fields.nth(i)
    const id = await f.getAttribute('id')
    const label = id ? ((await d.locator(`label[for="${id}"]`).first().innerText().catch(() => '')) || '').replace(/\*/g, '').trim() : ''
    const tag = await f.evaluate((e) => e.tagName)
    const type = (await f.getAttribute('type')) || ''
    const v = over[label]
    if (tag === 'SELECT') {
      if (v) await f.selectOption({ label: v })
      else {
        const opts = await f.locator('option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value).filter(Boolean))
        if (opts.length) await f.selectOption(opts[0])
      }
    } else if (type === 'time') await f.fill(v ?? '08:00')
    else if (type === 'number') await f.fill(v ?? '12')
    else if (type === 'date') await f.fill(v ?? '2026-08-10')
    else await f.fill(v ?? 'QA test')
  }
}

export async function expectToast(page: Page, re?: RegExp) {
  const t = page.locator('[role=status], [role=alert]').filter({ hasText: re ?? /./ }).first()
  await expect(t).toBeVisible({ timeout: 8000 })
  return (await t.innerText()).replace(/\s+/g, ' ')
}
