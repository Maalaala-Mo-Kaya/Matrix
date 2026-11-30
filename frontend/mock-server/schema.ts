// DEV ONLY: shape of the file-backed mock database (mock-server/db.json).
// It mirrors the tables the FastAPI backend will own. The real backend stores
// hashes; this mock keeps plain-text values so developers can read and edit them.

import { SCHOOL_KEYS, SCHOOL_SCHEMA_VERSION, type SchoolData } from './school.ts'

export type ThemePreference = 'system' | 'light' | 'dark'

export interface AdminAccountRow {
  password: string
  theme: ThemePreference | null
}

export interface SecurityQuestionRow {
  id: string
  text: string
  answer: string
}

export interface RecoveryStateRow {
  attempts: number
  /** ISO timestamp, or null when recovery is not locked. */
  locked_until: string | null
}

export interface SessionRow {
  id: string
  /** ISO timestamp. */
  created_at: string
}

export interface ResetTokenRow {
  token: string
  /** ISO timestamp. */
  expires_at: string
}

export interface Db extends SchoolData {
  _comment?: string
  admin_account: AdminAccountRow
  security_questions: SecurityQuestionRow[]
  recovery_state: RecoveryStateRow
  sessions: SessionRow[]
  reset_tokens: ResetTokenRow[]
}

export const MAX_RECOVERY_ATTEMPTS = 3
export const RECOVERY_LOCK_MS = 5 * 60 * 1000
export const RESET_TOKEN_TTL_MS = 10 * 60 * 1000
export const MIN_QUESTIONS = 1
export const MAX_QUESTIONS = 5
export const SESSION_COOKIE = 'matrix_session'

export const isThemePreference = (value: unknown): value is ThemePreference =>
  value === 'system' || value === 'light' || value === 'dark'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isString = (value: unknown): value is string => typeof value === 'string'

export const EMPTY_SCHOOL: SchoolData = {
  schema_version: SCHOOL_SCHEMA_VERSION,
  semester_types: [],
  academic_terms: [],
  workspace: { term_id: null },
  departments: [],
  programs: [],
  courses: [],
  blocks: [],
  time_shifts: [],
  buildings: [],
  room_types: [],
  rooms: [],
  room_priority_rules: [],
  subjects: [],
  unit_rules: [],
  subject_teacher_priority: [],
  curriculum_versions: [],
  curriculum: [],
  employment_types: [],
  faculties: [],
  tesda_batches: [],
  schedule_entries: [],
  schedule_exceptions: [],
}

/**
 * True when the raw file's school tables are missing or from an older shape,
 * so they must be refreshed from the seed (auth data is kept).
 */
export function needsSchoolUpgrade(raw: unknown): boolean {
  if (!isRecord(raw)) return true
  return raw.schema_version !== SCHOOL_SCHEMA_VERSION || SCHOOL_KEYS.some((key) => !(key in raw))
}

/**
 * The school tables of a raw file. They are dev sample data, so each table is
 * only checked for the right container type; a missing one comes from
 * `fallback` (the seed), or is empty.
 */
function parseSchool(raw: Record<string, unknown>, fallback: SchoolData | null): SchoolData {
  const base = fallback ?? EMPTY_SCHOOL
  const pick = <K extends keyof SchoolData>(key: K): SchoolData[K] => {
    const value = raw[key]
    if (key === 'workspace') {
      return (isRecord(value) && (value.term_id === null || isString(value.term_id)) ? value : base[key]) as SchoolData[K]
    }
    if (key === 'schema_version') return (typeof value === 'number' ? value : base[key]) as SchoolData[K]
    return (Array.isArray(value) ? value : base[key]) as SchoolData[K]
  }
  return Object.fromEntries(SCHOOL_KEYS.map((key) => [key, pick(key)])) as unknown as SchoolData
}

/**
 * Validates a parsed db.json (which developers may edit by hand) and returns a
 * well-formed Db. Throws an Error naming the first broken field. School tables
 * the file lacks are taken from `fallback` (the seed) when given.
 */
export function parseDb(raw: unknown, fallback: SchoolData | null = null): Db {
  if (!isRecord(raw)) throw new Error('the top level must be a JSON object')

  const account = raw.admin_account
  if (!isRecord(account) || !isString(account.password)) {
    throw new Error('"admin_account.password" must be a string')
  }

  const questions = raw.security_questions
  if (
    !Array.isArray(questions) ||
    !questions.every((q) => isRecord(q) && isString(q.id) && isString(q.text) && isString(q.answer))
  ) {
    throw new Error('"security_questions" must be an array of { id, text, answer } strings')
  }

  const recovery = isRecord(raw.recovery_state) ? raw.recovery_state : {}
  const sessions = Array.isArray(raw.sessions) ? raw.sessions : []
  const tokens = Array.isArray(raw.reset_tokens) ? raw.reset_tokens : []

  return {
    ...(isString(raw._comment) ? { _comment: raw._comment } : {}),
    ...parseSchool(raw, fallback),
    admin_account: {
      password: account.password,
      theme: isThemePreference(account.theme) ? account.theme : null,
    },
    security_questions: questions.map((q) => ({ id: q.id, text: q.text, answer: q.answer })),
    recovery_state: {
      attempts: typeof recovery.attempts === 'number' ? recovery.attempts : 0,
      locked_until: isString(recovery.locked_until) ? recovery.locked_until : null,
    },
    sessions: sessions.filter(
      (s): s is SessionRow => isRecord(s) && isString(s.id) && isString(s.created_at),
    ),
    reset_tokens: tokens.filter(
      (t): t is ResetTokenRow => isRecord(t) && isString(t.token) && isString(t.expires_at),
    ),
  }
}
