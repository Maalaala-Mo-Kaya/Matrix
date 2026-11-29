import { IS_TEST } from '@/shared/config'
import { dashboardSummary, listTerms, selectWorkspaceTerm, type SchoolData } from '../../../../mock-server/school.ts'
import { routeConfig } from '../../../../mock-server/configRouter.ts'
import { ApiError, SessionExpiredError } from '../errors'
import type { Api, ThemePreference } from '../types'
import { MOCK_DEV_PASSWORD, MOCK_LOCK_MS, MOCK_MAX_ATTEMPTS, MOCK_RECOVERY_QUESTIONS, MOCK_SCHOOL } from './fixtures'

/** All mock state lives in localStorage under these keys, so it survives a reload. */
export const MOCK_STORAGE_KEYS = {
  session: 'matrix.mock.session',
  password: 'matrix.mock.password',
  attempts: 'matrix.mock.recovery.attempts',
  lockedUntil: 'matrix.mock.recovery.lockedUntil',
  resetToken: 'matrix.mock.resetToken',
  theme: 'matrix.mock.theme',
  school: 'matrix.mock.school',
} as const

const KEYS = MOCK_STORAGE_KEYS
const normalize = (value: string) => value.trim().toLowerCase()
const isThemePreference = (value: unknown): value is ThemePreference =>
  value === 'system' || value === 'light' || value === 'dark'

export interface MockApiOptions {
  /** Artificial latency range in ms. Default 300-600 (0 under Vitest). */
  delayMs?: readonly [number, number]
}

export function createMockApi(options: MockApiOptions = {}): Api {
  const [minDelay, maxDelay] = options.delayMs ?? (IS_TEST ? [0, 0] : [300, 600])

  const wait = () =>
    new Promise<void>((resolve) => setTimeout(resolve, minDelay + Math.random() * (maxDelay - minDelay)))

  const currentPassword = () => localStorage.getItem(KEYS.password) ?? MOCK_DEV_PASSWORD
  const hasSession = () => localStorage.getItem(KEYS.session) === '1'
  const requireSession = () => {
    if (!hasSession()) throw new SessionExpiredError()
  }

  /** School data (terms, workspace, records) starts from the seed and persists in localStorage. */
  const readSchool = (): SchoolData => {
    const stored = localStorage.getItem(KEYS.school)
    if (!stored) return MOCK_SCHOOL
    try {
      return { ...MOCK_SCHOOL, ...(JSON.parse(stored) as Partial<SchoolData>) }
    } catch {
      return MOCK_SCHOOL
    }
  }
  const writeSchool = (school: SchoolData) => localStorage.setItem(KEYS.school, JSON.stringify(school))

  /** Returns the active lock; once it has expired, clears it and resets the attempt counter. */
  const activeLock = (): string | null => {
    const until = localStorage.getItem(KEYS.lockedUntil)
    if (!until) return null
    if (new Date(until).getTime() > Date.now()) return until
    localStorage.removeItem(KEYS.lockedUntil)
    localStorage.removeItem(KEYS.attempts)
    return null
  }

  return {
    async getSession() {
      await wait()
      const theme = localStorage.getItem(KEYS.theme)
      return { authenticated: hasSession(), theme: isThemePreference(theme) ? theme : null }
    },

    async login(password) {
      await wait()
      if (password !== currentPassword()) return { ok: false, code: 'E1.1' }
      localStorage.setItem(KEYS.session, '1')
      return { ok: true }
    },

    async logout() {
      await wait()
      localStorage.removeItem(KEYS.session)
    },

    async getRecoveryQuestions() {
      await wait()
      return {
        questions: MOCK_RECOVERY_QUESTIONS.map(({ id, text }) => ({ id, text })),
        lockedUntil: activeLock(),
      }
    },

    async verifyRecoveryAnswers(answers) {
      await wait()
      const locked = activeLock()
      if (locked) return { ok: false, attemptsLeft: 0, lockedUntil: locked }

      const allCorrect = MOCK_RECOVERY_QUESTIONS.every((question) => {
        const given = answers.find((a) => a.id === question.id)
        return given !== undefined && normalize(given.answer) === normalize(question.answer)
      })

      if (allCorrect) {
        localStorage.removeItem(KEYS.attempts)
        const token = crypto.randomUUID()
        localStorage.setItem(KEYS.resetToken, token)
        return { ok: true, resetToken: token }
      }

      const attempts = Number(localStorage.getItem(KEYS.attempts) ?? '0') + 1
      if (attempts >= MOCK_MAX_ATTEMPTS) {
        const until = new Date(Date.now() + MOCK_LOCK_MS).toISOString()
        localStorage.setItem(KEYS.lockedUntil, until)
        localStorage.removeItem(KEYS.attempts)
        return { ok: false, attemptsLeft: 0, lockedUntil: until }
      }
      localStorage.setItem(KEYS.attempts, String(attempts))
      return { ok: false, attemptsLeft: MOCK_MAX_ATTEMPTS - attempts, lockedUntil: null }
    },

    async resetPassword(resetToken, newPassword) {
      await wait()
      const issued = localStorage.getItem(KEYS.resetToken)
      if (!issued || issued !== resetToken) {
        return { ok: false, message: 'This reset link is no longer valid. Start again.' }
      }
      localStorage.removeItem(KEYS.resetToken) // a token works once
      localStorage.setItem(KEYS.password, newPassword)
      return { ok: true }
    },

    async getTerms() {
      await wait()
      requireSession()
      return listTerms(readSchool())
    },

    async selectWorkspaceTerm(termId) {
      await wait()
      requireSession()
      const school = readSchool()
      const result = selectWorkspaceTerm(school, termId)
      if (!result.ok) throw new Error(result.message)
      if (result.next) writeSchool(result.next)
      return { ...listTerms(result.next ?? school), archivedCount: result.archivedCount }
    },

    async config(method, path, body) {
      await wait()
      requireSession()
      const school = readSchool()
      const result = routeConfig(method, path, body, school, () => crypto.randomUUID().slice(0, 10))
      if (result.next) writeSchool(result.next)
      if (result.status >= 400) throw new ApiError(result.status, (result.body ?? {}) as Record<string, unknown>)
      return result.body
    },

    async getDashboardSummary() {
      await wait()
      requireSession()
      return dashboardSummary(readSchool())
    },

    async setThemePreference(theme) {
      await wait()
      if (!hasSession()) throw new Error('Not authenticated')
      localStorage.setItem(KEYS.theme, theme)
    },
  }
}

// Marked pure so production builds (which use httpApi) can drop the mock and its dev fixtures.
export const mockApi: Api =/* @__PURE__ */ createMockApi()
