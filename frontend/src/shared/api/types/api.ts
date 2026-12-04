// Theme fields are unused by the light-only UI; kept for contract parity.
export type ThemePreference = 'system' | 'light' | 'dark'

/** The signed-in person: their role and what the role allows (codes like "config.write"). */
export interface SessionUser {
  username: string
  displayName: string
  role: string
  permissions: string[]
}

export interface Session {
  authenticated: boolean
  theme: ThemePreference | null
  user: SessionUser | null
}

export interface RecoveryQuestion {
  id: string
  text: string
}

export interface RecoveryAnswer {
  id: string
  answer: string
}

export interface AuthApi {
  getSession(): Promise<Session>
  /** code 'THROTTLED' (HTTP 429) carries the server's message, shown instead of the generic error. */
  login(username: string, password: string): Promise<{ ok: true } | { ok: false; code: 'E1.1' } | { ok: false; code: 'THROTTLED'; message: string }>
  logout(): Promise<void>
  getRecoveryQuestions(username: string): Promise<{ questions: RecoveryQuestion[]; lockedUntil: string | null }>
  verifyRecoveryAnswers(
    username: string,
    answers: RecoveryAnswer[],
  ): Promise<{ ok: true; resetToken: string } | { ok: false; attemptsLeft: number; lockedUntil: string | null }>
  resetPassword(resetToken: string, newPassword: string): Promise<{ ok: true } | { ok: false; message: string }>
  /**
   * Changes the password of the signed-in user; other sessions are signed out.
   * `field` names the input a 400 refers to; code 'THROTTLED' (HTTP 429) carries the server's message, as in login.
   */
  changePassword(
    currentPassword: string,
    newPassword: string,
  ): Promise<
    | { ok: true }
    | { ok: false; code: 'INVALID'; field: 'current_password' | 'new_password' | null; message: string }
    | { ok: false; code: 'THROTTLED'; message: string }
  >
  /** Replaces the security questions (needs a session). Answers are write-only and never returned. */
  saveRecoveryQuestions(questions: { id?: string; text: string; answer: string }[]): Promise<RecoveryQuestion[]>
  /** Changes the display name of the signed-in user (1 to 60 characters). */
  updateProfile(displayName: string): Promise<void>
  // Unused by the light-only UI; kept for contract parity.
  /** Rejects when there is no session. */
  setThemePreference(theme: ThemePreference): Promise<void>
}

// ---------- Dashboard Hub (flowchart pages 03 and 05) ----------

export interface Term {
  id: string
  academicYear: string
  semesterTypeId: string
  semesterName: string
  semesterCode: string
  /** Archived terms are read-only everywhere. */
  isArchived: boolean
  /** "AY 2025-2026 · 1st Semester" */
  label: string
}

export interface TermList {
  /** Newest first. */
  terms: Term[]
  /** null only when no term exists yet. */
  workspaceTermId: string | null
}

export type KpiKey = 'faculties' | 'buildings' | 'subjects' | 'rooms' | 'programs' | 'departments' | 'courses' | 'blocks'

export type SetupCheckKey =
  | 'term'
  | 'buildings'
  | 'rooms'
  | 'departments'
  | 'blocks'
  | 'subjects'
  | 'curriculum'
  | 'faculties'

export interface SetupCheck {
  key: SetupCheckKey
  label: string
  ok: boolean
  detail: string
  /** Ready, but with something worth fixing (for example a block without a headcount). */
  warning: boolean
}

export interface DashboardSummary {
  /** All records, active and inactive (flowchart 03 note). */
  counts: Record<KpiKey, number>
  activeCounts: Record<KpiKey, number>
  blocksPerCourse: { courseId: string; code: string; name: string; programName: string; count: number }[]
  /** The D3.3 prerequisites for generating the workspace term's schedule. */
  setup: SetupCheck[]
  schedule: { termId: string | null; slotCount: number; openExceptions: number }
}

export interface HubApi {
  getTerms(): Promise<TermList>
  /** Selecting a newer term archives every older one; the result reports how many. */
  selectWorkspaceTerm(termId: string): Promise<TermList & { archivedCount: number }>
  getDashboardSummary(): Promise<DashboardSummary>
}

export interface ConfigTransport {
  /**
   * Calls /api/config/{path}. Resolves with the JSON body (undefined for 204);
   * rejects with ApiError (400/404/409) or SessionExpiredError (401).
   */
  config(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown, signal?: AbortSignal): Promise<unknown>
  /** Same contract for /api/schedule/{path} (Generate Schedule, flowchart 18 to 20). */
  schedule(method: 'GET' | 'POST', path: string, body?: unknown): Promise<unknown>
}

export type Api = AuthApi & HubApi & ConfigTransport
