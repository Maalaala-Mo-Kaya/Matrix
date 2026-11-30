// DEV ONLY: the two bulk uploads (flowchart 14 Curriculum, 15A Faculty) as
// pure functions. The browser parses the CSV into rows and sends them here to
// be flagged; the user fixes or reviews every flag; then import saves all
// rows in one change (all or nothing). The system never merges or guesses.

import { DAYS, type CurriculumRow, type Day, type FacultyRow, type SchoolData, type SubjectRow, type TimeWindow } from './school.ts'

type Input = Record<string, unknown>
const str = (v: unknown) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : v === null || v === undefined ? '' : String(v).trim())
const norm = (v: string) => v.replace(/\s+/g, '').toLowerCase()

export type Severity = 'block' | 'review' | 'info'
export interface Flag {
  badge: string
  severity: Severity
  message: string
  /** Column the flag points at, so the UI can mark the cell. */
  field?: string
}

export interface CheckedRow {
  row_id: string
  values: Record<string, string>
  flags: Flag[]
  /** True when the row has no blocking flag, and every review flag is marked reviewed. */
  ready: boolean
  reviewed: boolean
  use_existing: boolean
  /** Existing subject or teacher id the row matched, when any. */
  match_id: string | null
}

const finish = (row: Omit<CheckedRow, 'ready'>): CheckedRow => {
  const blocked = row.flags.some((f) => f.severity === 'block')
  const needsReview = row.flags.some((f) => f.severity === 'review')
  return { ...row, ready: !blocked && (!needsReview || row.reviewed || row.use_existing) }
}

function incomingRows(input: Input): { row_id: string; values: Record<string, string>; reviewed: boolean; use_existing: boolean }[] {
  const rows = Array.isArray(input.rows) ? input.rows : []
  return rows.slice(0, 2000).map((r, i) => {
    const row = (typeof r === 'object' && r !== null ? r : {}) as Input
    const values = (typeof row.values === 'object' && row.values !== null ? row.values : {}) as Input
    return {
      row_id: str(row.row_id) || `row-${i + 1}`,
      values: Object.fromEntries(Object.entries(values).map(([k, v]) => [k, str(v)])),
      reviewed: row.reviewed === true,
      use_existing: row.use_existing === true,
    }
  })
}

// ---------- Curriculum (flowchart 14) ----------

export const CURRICULUM_COLUMNS = ['year_level', 'semester', 'code', 'title', 'lecture_units', 'lab_units'] as const

function semesterFor(db: SchoolData, heading: string) {
  const h = heading.trim().toLowerCase()
  if (!h) return null
  return (
    db.semester_types.find((t) => {
      const words = [t.name, t.code, ...t.aliases.split(',')].map((w) => w.trim().toLowerCase()).filter(Boolean)
      return words.includes(h)
    }) ?? null
  )
}

const unitValue = (raw: string) => {
  const m = /^\(?\s*(\d+(?:\.\d+)?)\s*\)?$/.exec(raw)
  return m ? Number(m[1]) : null
}

export function checkCurriculum(input: Input, db: SchoolData) {
  const course = db.courses.find((c) => c.id === input.course_id)
  if (!course) return { error: 'Choose the course this prospectus belongs to.' }
  const program = db.programs.find((p) => p.id === course.program_id)
  const effectiveYear = Number(input.effective_year)
  const version = db.curriculum_versions.find((v) => v.course_id === course.id && v.effective_year === effectiveYear)
  const rows = incomingRows(input)

  const codeCount = new Map<string, number>()
  const titleCount = new Map<string, number>()
  for (const r of rows) {
    if (r.values.code) codeCount.set(norm(r.values.code), (codeCount.get(norm(r.values.code)) ?? 0) + 1)
    if (r.values.title) titleCount.set(norm(r.values.title), (titleCount.get(norm(r.values.title)) ?? 0) + 1)
  }

  const checked = rows.map((r) => {
    const v = r.values
    const flags: Flag[] = []
    for (const col of CURRICULUM_COLUMNS) {
      if (!v[col]) flags.push({ badge: 'Needs Input', severity: 'block', message: `${col.replace('_', ' ')} is empty.`, field: col })
    }
    const year = Number(v.year_level)
    if (v.year_level && (!Number.isInteger(year) || (program && (year < program.min_year || year > program.max_year)))) {
      flags.push({ badge: 'Incorrect Data', severity: 'block', message: `Year level must be ${program?.min_year}–${program?.max_year} for ${program?.name}.`, field: 'year_level' })
    }
    const type = semesterFor(db, v.semester)
    if (v.semester && !type) {
      flags.push({ badge: 'Incorrect Data', severity: 'block', message: `"${v.semester}" matches no semester type or its other words.`, field: 'semester' })
    }
    const lec = unitValue(v.lecture_units)
    const lab = unitValue(v.lab_units)
    if (v.lecture_units && lec === null) flags.push({ badge: 'Incorrect Data', severity: 'block', message: 'Lecture units must be a number.', field: 'lecture_units' })
    if (v.lab_units && lab === null) flags.push({ badge: 'Incorrect Data', severity: 'block', message: 'Lab units must be a number.', field: 'lab_units' })
    if (lec === 0 && lab === 0) flags.push({ badge: 'Incorrect Data', severity: 'block', message: 'Lecture and lab units cannot both be 0.', field: 'lab_units' })

    if (v.code && (codeCount.get(norm(v.code)) ?? 0) > 1) flags.push({ badge: 'Duplicate in File', severity: 'block', message: 'This code appears more than once in the file.', field: 'code' })
    else if (v.title && (titleCount.get(norm(v.title)) ?? 0) > 1) flags.push({ badge: 'Duplicate in File', severity: 'block', message: 'This title appears more than once in the file.', field: 'title' })

    const byCode = v.code ? db.subjects.find((s) => norm(s.code) === norm(v.code)) : undefined
    const byTitle = v.title ? db.subjects.find((s) => norm(s.title) === norm(v.title)) : undefined
    let canUseExisting = false
    if (byCode) {
      const sameTitle = norm(byCode.title) === norm(v.title)
      if (!sameTitle) {
        flags.push({ badge: 'Code-Title Mismatch', severity: 'review', message: `${byCode.code} already exists as "${byCode.title}". Marked reviewed, the row uses that existing subject; to add a new subject, change the code.`, field: 'title' })
      } else {
        const sameUnits = byCode.lecture_units === lec && byCode.lab_units === lab
        const taught = !type || byCode.all_semesters || byCode.semester_type_ids.includes(type.id)
        if (!taught) flags.push({ badge: 'Semester Not Offered', severity: 'review', message: `${byCode.code} is not taught in the ${type?.name}.`, field: 'semester' })
        flags.push({ badge: 'Duplicate Code', severity: 'review', message: sameUnits ? 'This subject already exists. Use the existing subject?' : 'This code exists with different units.', field: 'code' })
        canUseExisting = sameUnits && taught
      }
    } else if (byTitle) {
      flags.push({ badge: 'Matching Title Found', severity: 'review', message: `The title already exists under ${byTitle.code}.`, field: 'title' })
    }
    if (version && byCode && type && db.curriculum.some((c) => c.version_id === version.id && c.subject_id === byCode.id && c.year_level === year && c.semester_type_id === type.id)) {
      flags.push({ badge: 'Curriculum Row Exists', severity: 'review', message: 'This version already lists the subject in this year and semester.' })
    }

    return finish({
      ...r,
      use_existing: r.use_existing && canUseExisting,
      flags,
      match_id: byCode?.id ?? byTitle?.id ?? null,
    })
  })

  return { rows: checked, can_save: checked.length > 0 && checked.every((r) => r.ready) }
}

export function importCurriculum(input: Input, db: SchoolData, newId: () => string) {
  const result = checkCurriculum(input, db)
  if ('error' in result) return { error: result.error }
  if (!result.can_save) return { error: 'Resolve every flagged row before saving.' }
  const year = Number(input.effective_year)
  if (!Number.isInteger(year) || year < 1990 || year > 2100) return { error: 'Enter the effective school year (for example 2024 for SY 2024-2025).' }
  const courseId = input.course_id as string

  let next: SchoolData = db
  let version = db.curriculum_versions.find((v) => v.course_id === courseId && v.effective_year === year)
  if (!version) {
    version = { id: `cv-${newId()}`, course_id: courseId, effective_year: year }
    next = { ...next, curriculum_versions: [...next.curriculum_versions, version] }
  }

  const subjects: SubjectRow[] = []
  const rows: CurriculumRow[] = []
  let created = 0
  let skipped = 0
  for (const r of result.rows) {
    const v = r.values
    const type = semesterFor(db, v.semester)
    if (!type) continue
    if (r.flags.some((f) => f.badge === 'Curriculum Row Exists')) {
      skipped += 1
      continue
    }
    const existing = db.subjects.find((s) => norm(s.code) === norm(v.code))
    let subjectId = existing?.id
    if (!existing) {
      const subject: SubjectRow = {
        id: `s-${newId()}`,
        code: v.code.toUpperCase(),
        title: v.title,
        lecture_units: unitValue(v.lecture_units) ?? 0,
        lab_units: unitValue(v.lab_units) ?? 0,
        all_semesters: false,
        semester_type_ids: [type.id],
        lecture_room_type_id: null,
        lab_room_type_id: null,
        lecture_sessions: null,
        lab_sessions: null,
        department_id: null,
        is_active: true,
      }
      subjects.push(subject)
      subjectId = subject.id
      created += 1
    }
    rows.push({ id: `cur-${newId()}`, version_id: version.id, course_id: courseId, subject_id: subjectId as string, year_level: Number(v.year_level), semester_type_id: type.id })
  }

  next = { ...next, subjects: [...next.subjects, ...subjects], curriculum: [...next.curriculum, ...rows] }
  return { next, summary: { curriculum_rows: rows.length, new_subjects: created, skipped, version_id: version.id } }
}

// ---------- Faculty (flowchart 15A) ----------

export const FACULTY_COLUMNS = ['name', 'department', 'employment_type', 'levels', 'subjects', 'windows'] as const

const findByName = <T extends { id: string; name: string }>(rows: T[], name: string) => rows.find((r) => norm(r.name) === norm(name))

function parseWindows(raw: string): { windows: TimeWindow[]; error: string | null } {
  if (!raw) return { windows: [], error: null }
  const windows: TimeWindow[] = []
  for (const part of raw.split(';').map((p) => p.trim()).filter(Boolean)) {
    const m = /^([A-Za-z]{3})\w*\s+(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/.exec(part)
    const day = m ? ((m[1][0].toUpperCase() + m[1].slice(1, 3).toLowerCase()) as Day) : null
    const pad = (t: string) => t.padStart(5, '0')
    if (!m || !day || !DAYS.includes(day)) return { windows: [], error: `"${part}" is not like "Mon 08:00-12:00".` }
    const start = pad(m[2])
    const end = pad(m[3])
    if (end <= start) return { windows: [], error: `"${part}": the end must be later than the start.` }
    windows.push({ day, start, end })
  }
  return { windows, error: null }
}

export function checkFaculty(input: Input, db: SchoolData) {
  const rows = incomingRows(input)
  const keyCount = new Map<string, number>()
  for (const r of rows) {
    const key = `${norm(r.values.name)}|${norm(r.values.department)}`
    if (r.values.name) keyCount.set(key, (keyCount.get(key) ?? 0) + 1)
  }
  const checked = rows.map((r) => {
    const v = r.values
    const flags: Flag[] = []
    if (!v.name) flags.push({ badge: 'Needs Input', severity: 'block', message: 'The teacher needs a name.', field: 'name' })
    const department = v.department ? findByName(db.departments, v.department) : undefined
    if (v.department && !department) flags.push({ badge: 'Unknown Department', severity: 'block', message: `No department is named "${v.department}".`, field: 'department' })
    const employment = v.employment_type ? findByName(db.employment_types, v.employment_type) : undefined
    if (v.employment_type && !employment) flags.push({ badge: 'Unknown Employment Type', severity: 'block', message: `No employment type is named "${v.employment_type}".`, field: 'employment_type' })

    const subjectNames = v.subjects ? v.subjects.split(';').map((s) => s.trim()).filter(Boolean) : []
    const canTeachAll = subjectNames.length === 1 && norm(subjectNames[0]) === 'all'
    const unknownSubjects = canTeachAll ? [] : subjectNames.filter((s) => !db.subjects.some((x) => norm(x.code) === norm(s) || norm(x.title) === norm(s)))
    if (unknownSubjects.length) flags.push({ badge: 'Unknown Subject', severity: 'block', message: `Unknown: ${unknownSubjects.join(', ')}.`, field: 'subjects' })

    const levelNames = v.levels ? v.levels.split(/[;,]/).map((s) => s.trim()).filter(Boolean) : []
    const unknownLevels = levelNames.filter((l) => norm(l) !== 'all' && !findByName(db.programs, l))
    if (unknownLevels.length) flags.push({ badge: 'Incorrect Data', severity: 'block', message: `Unknown level: ${unknownLevels.join(', ')}.`, field: 'levels' })

    const { error } = parseWindows(v.windows)
    if (error) flags.push({ badge: 'Incorrect Time Window', severity: 'block', message: error, field: 'windows' })

    if (v.name && (keyCount.get(`${norm(v.name)}|${norm(v.department)}`) ?? 0) > 1) {
      flags.push({ badge: 'Duplicate in File', severity: 'block', message: 'The same name and department appear twice in this file.', field: 'name' })
    }
    const duplicate = v.name ? db.faculties.find((f) => norm(f.name) === norm(v.name) && (f.department_id ?? '') === (department?.id ?? '')) : undefined
    if (duplicate) flags.push({ badge: 'Duplicate Teacher', severity: 'review', message: 'A teacher with this name already exists in this department. Keep as a new teacher?', field: 'name' })

    const missing = [!v.department && 'department', !v.employment_type && 'employment type', !v.windows && 'time windows', !v.subjects && 'subjects'].filter(Boolean)
    if (missing.length) flags.push({ badge: 'Incomplete', severity: 'info', message: `Missing ${missing.join(', ')}. The teacher can be saved and completed later.` })

    return finish({ ...r, use_existing: false, flags, match_id: duplicate?.id ?? null })
  })
  return { rows: checked, can_save: checked.length > 0 && checked.every((r) => r.ready) }
}

export function importFaculty(input: Input, db: SchoolData, newId: () => string) {
  const result = checkFaculty(input, db)
  if (!result.can_save) return { error: 'Resolve every flagged row before saving.' }
  const created: FacultyRow[] = result.rows.map((r) => {
    const v = r.values
    const subjectNames = v.subjects ? v.subjects.split(';').map((s) => s.trim()).filter(Boolean) : []
    const canTeachAll = subjectNames.length === 1 && norm(subjectNames[0]) === 'all'
    const levelNames = v.levels ? v.levels.split(/[;,]/).map((s) => s.trim()).filter(Boolean) : []
    const levels = levelNames.length === 0 || levelNames.some((l) => norm(l) === 'all') ? ['all'] : levelNames.map((l) => findByName(db.programs, l)?.id as string)
    return {
      id: `f-${newId()}`,
      name: v.name,
      department_id: v.department ? (findByName(db.departments, v.department)?.id ?? null) : null,
      employment_type_id: v.employment_type ? (findByName(db.employment_types, v.employment_type)?.id ?? null) : null,
      levels_taught: levels,
      can_teach_all: canTeachAll,
      subject_ids: canTeachAll ? [] : subjectNames.map((s) => db.subjects.find((x) => norm(x.code) === norm(s) || norm(x.title) === norm(s))?.id as string),
      time_windows: parseWindows(v.windows).windows,
      is_active: true,
    }
  })
  return { next: { ...db, faculties: [...db.faculties, ...created] }, summary: { teachers: created.length, incomplete: created.filter((f) => !f.department_id || !f.employment_type_id).length } }
}
