import { test, expect } from '@playwright/test'
import { ARCHIVED_TERM, NEWEST_TERM, check, ensureNewestTerm, login, note, selectTerm, setArea, shot, watch } from './helpers'

test('auth, shell, dashboard, term switcher, logout', async ({ page, context }) => {
  let where = 'login'
  watch(page, () => where)
  setArea('Login')
  await page.goto('/login')
  await check(page, 'login page loads', async () => { await expect(page.locator('input[type=password]')).toBeVisible() }, 'login-page')
  await check(page, 'empty submit shows required error', async () => {
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('alert').getByText('Enter your username and password.')).toBeVisible()
  }, 'login-empty-validation')
  await check(page, 'show/hide password toggle', async () => {
    await page.locator('input[type=password]').fill('x')
    await page.getByRole('button', { name: 'Show password' }).click()
    await expect(page.locator('input[type=text]').first()).toHaveValue('x')
    await page.getByRole('button', { name: /Hide password/ }).click()
    await expect(page.locator('input[type=password]')).toHaveValue('x')
    await page.locator('input[type=password]').fill('')
  })
  note('Login', 'wrong password', 'NOT TESTED on purpose: the login throttle could lock the admin.')
  await check(page, 'unauthenticated deep link redirects to login', async () => {
    await page.goto('/configuration')
    await expect(page).toHaveURL(/\/login/)
  })

  setArea('Forgot password')
  where = 'forgot-password'
  await page.goto('/login')
  await check(page, 'forgot password link opens page', async () => {
    await page.locator('a[href="/forgot-password"]').click()
    await expect(page).toHaveURL(/forgot-password/)
    await page.waitForTimeout(1200)
  }, 'forgot-password-page')
  await check(page, 'empty answers show validation', async () => {
    await page.getByLabel('Username').fill(process.env.MATRIX_USER ?? 'admin')
    await page.locator('form button[type=submit]').first().click()
    await page.waitForTimeout(1200)
    await page.locator('form button[type=submit]').first().click()
    await expect(page.getByText('Enter an answer.').first()).toBeVisible()
  }, 'forgot-password-empty-validation')
  await check(page, 'back to login link', async () => {
    await page.locator('a[href="/login"]').first().click()
    await expect(page).toHaveURL(/\/login/)
  })
  note('Forgot password', 'wrong answer / new password step', 'NOT TESTED: one wrong attempt risks the lockout counter on the only admin account; reset must not be completed.')

  setArea('Login')
  where = 'login'
  await check(page, 'successful login lands on dashboard', async () => {
    await login(page)
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  }, 'dashboard-loaded')
  // Guard: an earlier run may have left the workspace on an archived term.
  await ensureNewestTerm(page)
  await check(page, 'login page redirects away when signed in', async () => {
    await page.goto('/login')
    await expect(page).toHaveURL(/127.0.0.1:5173\/$/)
  })

  setArea('Dashboard')
  where = 'dashboard'
  await check(page, 'dashboard cards: readiness, counts, blocks per course, checklist', async () => {
    await page.goto('/')
    for (const t of ['Schedule readiness', 'Blocks per course', 'Setup checklist', 'Record counts']) await expect(page.getByText(t).first()).toBeVisible()
    // "8 of 8 ready" is only expected on the newest term (an archived term has no setup to check).
    await ensureNewestTerm(page)
    await expect(page.getByRole('img', { name: '8 of 8 ready' })).toBeVisible()
  }, 'dashboard-cards')
  for (const [label, path] of [['Configuration', '/configuration'], ['Generate Schedule', '/generate'], ['Problem Reports', '/problems'], ['Archives', '/archives'], ['Dashboard', '/']] as const) {
    await check(page, `sidebar nav: ${label}`, async () => {
      await page.getByRole('link', { name: label, exact: true }).first().click()
      await expect(page).toHaveURL(new RegExp(`127.0.0.1:5173${path === '/' ? '/$' : path}`))
    })
  }
  await check(page, 'dashboard Generate link', async () => {
    await page.goto('/')
    await page.getByRole('link', { name: 'Generate schedule' }).first().click()
    await expect(page).toHaveURL(/generate/)
  })
  await check(page, 'unknown route redirects to dashboard', async () => {
    await page.goto('/nope/zzz')
    await expect(page).toHaveURL(/127.0.0.1:5173\/$/)
  })

  setArea('Term switcher')
  where = 'term-switcher'
  await page.goto('/')
  await check(page, 'term selector opens', async () => {
    await page.getByRole('button', { name: /Workspace term/ }).first().click()
    await page.waitForTimeout(500)
    await expect(page.locator('[role=dialog], [role=listbox], [role=menu]').first()).toBeVisible()
  }, 'term-selector-open')
  // close the list again so the next step starts from a known state
  if (await page.getByRole('listbox', { name: 'Choose the workspace term' }).isVisible()) await page.getByRole('button', { name: /Workspace term/ }).first().click()
  await check(page, 'select archived term switches workspace to read-only', async () => {
    await selectTerm(page, ARCHIVED_TERM)
    await page.waitForTimeout(800)
    return (await page.locator('body').innerText()).includes('read-only') ? 'read-only shown' : 'no read-only text'
  }, 'term-switched-archived')
  await check(page, 'switch back to the newest term', async () => {
    await selectTerm(page, NEWEST_TERM)
    await page.waitForTimeout(600)
  }, 'term-back-to-active')

  setArea('Shell a11y')
  await check(page, 'skip link is first focus stop', async () => {
    await page.goto('/')
    await page.waitForLoadState('networkidle')
    await page.keyboard.press('Tab')
    await expect(page.getByText('Skip to content').first()).toBeFocused()
  })

  await ensureNewestTerm(page) // end-of-suite guard
  setArea('Session expiry')
  await check(page, 'cleared session cookie redirects to login', async () => {
    await context.clearCookies()
    await page.goto('/configuration')
    await expect(page).toHaveURL(/\/login/)
  }, 'session-expired-redirect')
  await login(page)
  setArea('Logout')
  await check(page, 'logout returns to login and blocks protected pages', async () => {
    await page.getByRole('button', { name: 'Account menu' }).click()
    await page.getByRole('menuitem', { name: 'Log out' }).click()
    await expect(page).toHaveURL(/\/login/)
    await page.goto('/')
    await expect(page).toHaveURL(/\/login/)
  }, 'after-logout')
  void shot
})
