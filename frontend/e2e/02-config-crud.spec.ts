import { test, expect, type Page } from '@playwright/test'
import { check, dialog, expectToast, fillDialog, login, openConfigTab, setArea, shot, watch } from './helpers'

interface Crud {
  tab: string
  slug: string
  addLabel: string
  /** Label of the field that makes the row unique. */
  keyLabel: string
  /** Value used for that field, and the text used to find the row buttons. */
  key: string
  /** Extra label overrides for the valid submit. */
  over?: Record<string, string>
  /** Label used to edit the row (changes a different field than the key). */
  editLabel: string
  editValue: string
  /** Invalid input test: overrides, and a regex the dialog should then show. */
  invalid?: { over: Record<string, string>; expect: RegExp; note: string }
  searchLabel?: string
  deleteBtn?: boolean
}

async function crud(page: Page, c: Crud) {
  setArea(c.tab)
  const rowBtn = (verb: string) => page.getByRole('button', { name: new RegExp(`^${verb} .*${c.key}`) }).first()
  await check(page, `${c.slug}: tab loads`, async () => {
    await openConfigTab(page, c.tab)
    await expect(page.getByRole('button', { name: c.addLabel })).toBeVisible()
  }, `${c.slug}-list`)
  await check(page, `${c.slug}: add dialog opens`, async () => {
    await page.getByRole('button', { name: c.addLabel }).click()
    await expect(dialog(page)).toBeVisible()
  }, `${c.slug}-add-dialog`)
  await check(page, `${c.slug}: empty submit shows required errors`, async () => {
    await dialog(page).getByRole('button', { name: 'Save' }).click()
    await page.waitForTimeout(500)
    await expect(dialog(page)).toBeVisible()
    const txt = await dialog(page).innerText()
    expect(txt).toMatch(/enter|choose|select|required|must|at least/i)
  }, `${c.slug}-create-validation`)
  if (c.invalid) {
    await check(page, `${c.slug}: invalid value rejected (${c.invalid.note})`, async () => {
      await fillDialog(dialog(page), { ...c.over, [c.keyLabel]: c.key, ...c.invalid!.over })
      await dialog(page).getByRole('button', { name: 'Save' }).click()
      await page.waitForTimeout(600)
      await expect(dialog(page)).toBeVisible()
      expect(await dialog(page).innerText()).toMatch(c.invalid!.expect)
    }, `${c.slug}-invalid-value`)
  }
  await check(page, `${c.slug}: cancel closes dialog without saving`, async () => {
    await dialog(page).getByRole('button', { name: 'Cancel' }).click()
    await expect(page.locator('[role=dialog]')).toHaveCount(0)
  })
  await check(page, `${c.slug}: Escape closes dialog`, async () => {
    await page.getByRole('button', { name: c.addLabel }).click()
    await page.keyboard.press('Escape')
    await expect(page.locator('[role=dialog]')).toHaveCount(0)
  })
  await check(page, `${c.slug}: successful create + toast + row appears`, async () => {
    await page.getByRole('button', { name: c.addLabel }).click()
    await fillDialog(dialog(page), { ...c.over, [c.keyLabel]: c.key })
    await dialog(page).getByRole('button', { name: 'Save' }).click()
    const t = await expectToast(page)
    await expect(page.locator('[role=dialog]')).toHaveCount(0)
    if (c.searchLabel) await page.getByRole('searchbox', { name: c.searchLabel }).or(page.getByLabel(c.searchLabel)).first().fill(c.key)
    await expect(rowBtn('Edit')).toBeVisible()
    return `toast: ${t}`
  }, `${c.slug}-create-success`)
  await check(page, `${c.slug}: duplicate key is rejected`, async () => {
    await page.getByRole('button', { name: c.addLabel }).click()
    await fillDialog(dialog(page), { ...c.over, [c.keyLabel]: c.key })
    await dialog(page).getByRole('button', { name: 'Save' }).click()
    await page.waitForTimeout(900)
    const stillOpen = await page.locator('[role=dialog]').count()
    const body = await page.locator('body').innerText()
    expect(stillOpen > 0 || /already|exists|duplicate|taken/i.test(body)).toBeTruthy()
    if (stillOpen) await dialog(page).getByRole('button', { name: 'Cancel' }).click()
    else throw new Error('Duplicate saved silently (dialog closed, no error)')
  }, `${c.slug}-duplicate`)
  await check(page, `${c.slug}: edit saves changes`, async () => {
    await rowBtn('Edit').click()
    await expect(dialog(page)).toBeVisible()
    await page.waitForTimeout(300)
    await shot(page, `${c.slug}-edit-dialog`)
    await fillDialog(dialog(page), { [c.editLabel]: c.editValue })
    await dialog(page).getByRole('button', { name: 'Save' }).click()
    return `toast: ${await expectToast(page)}`
  }, `${c.slug}-edit-success`)
  const verb = c.deleteBtn ? 'Delete' : 'Deactivate'
  await check(page, `${c.slug}: ${verb} confirm then Cancel keeps the row`, async () => {
    if (c.searchLabel) await page.getByLabel(c.searchLabel).first().fill(c.key)
    await rowBtn(verb).click()
    await expect(dialog(page)).toBeVisible()
    await shot(page, `${c.slug}-${verb.toLowerCase()}-confirm`)
    await dialog(page).getByRole('button', { name: /Cancel|Keep|No/ }).first().click()
    await expect(page.locator('[role=dialog]')).toHaveCount(0)
    await expect(rowBtn('Edit')).toBeVisible()
  })
  await check(page, `${c.slug}: ${verb} confirm removes/archives the QA row`, async () => {
    await rowBtn(verb).click()
    await dialog(page).getByRole('button', { name: new RegExp(`^(${verb}|Confirm|Yes|Archive|Remove)`) }).last().click()
    return `toast: ${await expectToast(page)}`
  }, `${c.slug}-${verb.toLowerCase()}-success`)
}

const T = Date.now().toString().slice(-5)

test('config CRUD tabs', async ({ page }) => {
  watch(page, () => 'configuration')
  await login(page)
  await crud(page, { tab: 'Buildings', slug: 'buildings', addLabel: 'Add building', keyLabel: 'Building name', key: `QA Bldg ${T}`, editLabel: 'Building name', editValue: `QA Bldg ${T} B`, deleteBtn: true })
  await crud(page, {
    tab: 'Time Shifts', slug: 'shifts', addLabel: 'Add shift', keyLabel: 'Shift name', key: `QA Shift ${T}`, editLabel: 'Start time', editValue: '07:30', deleteBtn: true,
    invalid: { over: { 'Start time': '10:00', 'End time': '09:00' }, expect: /after|before|later|earlier|end/i, note: 'end before start' },
  })
  await crud(page, {
    tab: 'Employment Type', slug: 'employment', addLabel: 'Add type', keyLabel: 'Name', key: `QA Emp ${T}`, over: { 'Minimum units': '6', 'Maximum units': '24' }, editLabel: 'Maximum units', editValue: '20', deleteBtn: true,
    invalid: { over: { 'Minimum units': '30', 'Maximum units': '10' }, expect: /minimum|maximum|less|greater|more/i, note: 'min above max' },
  })
  await crud(page, { tab: 'Department', slug: 'departments', addLabel: 'Add department', keyLabel: 'Department name', key: `QA Dept ${T}`, editLabel: 'Department name', editValue: `QA Dept ${T} B`, deleteBtn: true })
  await crud(page, {
    tab: 'Courses & Blocks', slug: 'courses', addLabel: 'Add course', keyLabel: 'Code', key: `QAC${T}`, over: { 'Course name': `QA Course ${T}` }, editLabel: 'Course name', editValue: `QA Course ${T} B`,
  })
  await crud(page, {
    tab: 'Rooms', slug: 'rooms', addLabel: 'Add room', keyLabel: 'Room name', key: `QA Room ${T}`, editLabel: 'Capacity', editValue: '35', searchLabel: 'Search rooms',
    invalid: { over: { Capacity: '0' }, expect: /capacity|at least|1|positive/i, note: 'capacity 0' },
  })
  await crud(page, {
    tab: 'Faculties', slug: 'faculties', addLabel: 'Add teacher', keyLabel: 'Full name', key: `QA Teacher ${T}`, editLabel: 'Full name', editValue: `QA Teacher ${T} B`, searchLabel: 'Search teachers',
  })
  await crud(page, {
    tab: 'Subjects & Units', slug: 'subjects', addLabel: 'Add subject', keyLabel: 'Subject code', key: `QAS${T}`, over: { 'Descriptive title': `QA Subject ${T}` }, editLabel: 'Descriptive title', editValue: `QA Subject ${T} B`, searchLabel: 'Search subjects',
    invalid: { over: { 'Lecture units': '-3' }, expect: /unit|0|negative|at least/i, note: 'negative units' },
  })
})
