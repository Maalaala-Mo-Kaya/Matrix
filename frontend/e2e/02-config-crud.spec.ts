import { test, expect, type Page } from '@playwright/test'
import { check, dialog, dialogs, ensureNewestTerm, expectToast, fillDialog, login, openConfigTab, setArea, shot, watch } from './helpers'

type Ops =
  | 'delete' // Buildings, Time Shifts, Employment types: Edit + Delete (confirm)
  | 'deactivate' // Rooms, Courses, Subjects: Edit + Deactivate (confirm)
  | 'deactivate-now' // Faculties: Deactivate runs at once for a teacher with no slots
  | 'both' // Departments: Edit + Deactivate/Reactivate + Delete

interface Crud {
  tab: string
  slug: string
  addLabel: string
  /** Label of the field that makes the row unique. */
  keyLabel: string
  /** Unique QA value for that field; row buttons are found by it (name or code). */
  key: string
  over?: Record<string, string>
  /** Label of the field changed by the edit (never a disabled one). */
  editLabel: string
  editValue: string
  invalid?: { over: Record<string, string>; expect: RegExp; note: string }
  searchLabel?: string
  ops: Ops
}

async function crud(page: Page, c: Crud) {
  setArea(c.tab)
  const rowBtn = (verb: string) => page.getByRole('button', { name: new RegExp(`^${verb} .*${c.key}`) }).first()
  const search = async () => {
    if (c.searchLabel) await page.getByLabel(c.searchLabel).first().fill(c.key)
  }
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
    await expect(dialogs(page)).toHaveCount(0)
  })
  await check(page, `${c.slug}: Escape closes dialog`, async () => {
    await page.getByRole('button', { name: c.addLabel }).click()
    await page.keyboard.press('Escape')
    await expect(dialogs(page)).toHaveCount(0)
  })
  await check(page, `${c.slug}: successful create + toast + row appears`, async () => {
    await page.getByRole('button', { name: c.addLabel }).click()
    await fillDialog(dialog(page), { ...c.over, [c.keyLabel]: c.key })
    await dialog(page).getByRole('button', { name: 'Save' }).click()
    const t = await expectToast(page)
    await expect(dialogs(page)).toHaveCount(0)
    await search()
    await expect(rowBtn('Edit')).toBeVisible()
    return `toast: ${t}`
  }, `${c.slug}-create-success`)
  await check(page, `${c.slug}: duplicate key is rejected`, async () => {
    await page.getByRole('button', { name: c.addLabel }).click()
    await fillDialog(dialog(page), { ...c.over, [c.keyLabel]: c.key })
    await dialog(page).getByRole('button', { name: 'Save' }).click()
    await page.waitForTimeout(900)
    if (!(await dialogs(page).count())) throw new Error('Duplicate saved silently (dialog closed, no error)')
    expect(await dialog(page).innerText()).toMatch(/already|exists|duplicate|taken|unique/i)
    await dialog(page).getByRole('button', { name: 'Cancel' }).click()
  }, `${c.slug}-duplicate`)
  await check(page, `${c.slug}: edit saves changes`, async () => {
    await search()
    await rowBtn('Edit').click()
    await expect(dialog(page)).toBeVisible()
    await page.waitForTimeout(300)
    await shot(page, `${c.slug}-edit-dialog`)
    // Only the named field is changed, so disabled fields and the row key are left alone.
    await fillDialog(dialog(page), { [c.editLabel]: c.editValue }, { only: true })
    await dialog(page).getByRole('button', { name: 'Save' }).click()
    return `toast: ${await expectToast(page)}`
  }, `${c.slug}-edit-success`)

  // The confirm is an alertdialog: Cancel keeps the row, Confirm toasts "X deleted." / "X deactivated.".
  const confirmed = async (verb: 'Delete' | 'Deactivate', done: RegExp) => {
    await check(page, `${c.slug}: ${verb} confirm then Cancel keeps the row`, async () => {
      await search()
      await rowBtn(verb).click()
      await expect(page.getByRole('alertdialog')).toBeVisible()
      await shot(page, `${c.slug}-${verb.toLowerCase()}-confirm`)
      await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click()
      await expect(dialogs(page)).toHaveCount(0)
      await expect(rowBtn('Edit')).toBeVisible()
    })
    await check(page, `${c.slug}: ${verb} confirm ${verb === 'Delete' ? 'removes' : 'deactivates'} the QA row`, async () => {
      await rowBtn(verb).click()
      // Important records ask for the item's name first; the confirm button stays off until it is typed.
      await expect(page.getByRole('alertdialog')).toBeVisible()
      const labels = page.getByRole('alertdialog').locator('label')
      const prompt = (await labels.count()) > 0 ? await labels.first().textContent() : null
      const name = /Type "(.*)" to confirm/.exec(prompt ?? '')?.[1]
      if (name) await page.getByRole('alertdialog').getByRole('textbox').fill(name)
      await page.getByRole('alertdialog').getByRole('button', { name: verb, exact: true }).click()
      const t = await expectToast(page, done)
      if (verb === 'Delete') await expect(rowBtn('Edit')).toHaveCount(0)
      else await expect(rowBtn('Reactivate')).toBeVisible()
      return `toast: ${t}`
    }, `${c.slug}-${verb.toLowerCase()}-success`)
  }

  if (c.ops === 'delete') await confirmed('Delete', /deleted\./)
  else if (c.ops === 'deactivate') await confirmed('Deactivate', /deactivated\./)
  else if (c.ops === 'deactivate-now') {
    await check(page, `${c.slug}: Deactivate runs at once (no slots) and offers Reactivate`, async () => {
      await search()
      await rowBtn('Deactivate').click()
      const t = await expectToast(page, /deactivated\./)
      await expect(rowBtn('Reactivate')).toBeVisible()
      return `toast: ${t}`
    }, `${c.slug}-deactivate-success`)
  } else {
    await confirmed('Deactivate', /deactivated\./)
    await check(page, `${c.slug}: Reactivate toggles back at once`, async () => {
      await rowBtn('Reactivate').click()
      const t = await expectToast(page, /reactivated\./)
      await expect(rowBtn('Deactivate')).toBeVisible()
      return `toast: ${t}`
    })
    await confirmed('Delete', /deleted\./)
  }
}

const T = Date.now().toString().slice(-5)

test('config CRUD tabs', async ({ page }) => {
  watch(page, () => 'configuration')
  await login(page)
  await ensureNewestTerm(page)
  try {
    await crud(page, { tab: 'Buildings', slug: 'buildings', addLabel: 'Add building', keyLabel: 'Building name', key: `QA Bldg ${T}`, editLabel: 'Building name', editValue: `QA Bldg ${T} B`, ops: 'delete' })
    await crud(page, {
      tab: 'Time Shifts', slug: 'shifts', addLabel: 'Add shift', keyLabel: 'Shift name', key: `QA Shift ${T}`, editLabel: 'Start time', editValue: '06:30', ops: 'delete',
      invalid: { over: { 'Start time': '10:00', 'End time': '09:00' }, expect: /after|before|later|earlier|end/i, note: 'end before start' },
    })
    await crud(page, {
      tab: 'Employment Types', slug: 'employment', addLabel: 'Add type', keyLabel: 'Name', key: `QA Emp ${T}`, over: { 'Minimum units': '6', 'Maximum units': '24' }, editLabel: 'Maximum units', editValue: '20', ops: 'delete',
      invalid: { over: { 'Minimum units': '30', 'Maximum units': '10' }, expect: /minimum|maximum|less|greater|more/i, note: 'min above max' },
    })
    await crud(page, { tab: 'Departments', slug: 'departments', addLabel: 'Add department', keyLabel: 'Department name', key: `QA Dept ${T}`, editLabel: 'Department name', editValue: `QA Dept ${T} B`, ops: 'both' })
    // A course's department, code and program are fixed once added: the edit only changes the course name.
    await crud(page, {
      tab: 'Courses & Blocks', slug: 'courses', addLabel: 'Add course', keyLabel: 'Code', key: `QAC${T}`, over: { 'Course name': `QA Course ${T}` }, editLabel: 'Course name', editValue: `QA Course ${T} B`, searchLabel: 'Search courses', ops: 'deactivate',
    })
    await crud(page, {
      tab: 'Rooms', slug: 'rooms', addLabel: 'Add room', keyLabel: 'Room name', key: `QA Room ${T}`, editLabel: 'Capacity', editValue: '35', searchLabel: 'Search rooms', ops: 'deactivate',
      invalid: { over: { Capacity: '0' }, expect: /capacity|at least|1|positive/i, note: 'capacity 0' },
    })
    await crud(page, {
      tab: 'Faculties', slug: 'faculties', addLabel: 'Add teacher', keyLabel: 'Full name', key: `QA Teacher ${T}`, editLabel: 'Full name', editValue: `QA Teacher ${T} B`, searchLabel: 'Search teachers', ops: 'deactivate-now',
    })
    await crud(page, {
      tab: 'Subjects & Units', slug: 'subjects', addLabel: 'Add subject', keyLabel: 'Subject code', key: `QAS${T}`, over: { 'Descriptive title': `QA Subject ${T}` }, editLabel: 'Descriptive title', editValue: `QA Subject ${T} B`, searchLabel: 'Search subjects', ops: 'deactivate',
      invalid: { over: { 'Lecture units': '-3' }, expect: /unit|0|negative|at least/i, note: 'negative units' },
    })
  } finally {
    await ensureNewestTerm(page).catch(() => {})
  }
})
