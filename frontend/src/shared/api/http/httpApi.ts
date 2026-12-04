import { ApiError, SessionExpiredError } from '../errors'
import type { Api, DashboardSummary, RecoveryQuestion, Session, SessionUser, TermList, ThemePreference } from '../types'

/**
 * REST contract (served by FastAPI; `npm run dev` proxies /api to it):
 *   GET  /api/auth/session             -> getSession            200 { authenticated, theme, user }
 *   POST /api/auth/login               -> login                 200 { ok: true } + HttpOnly cookie | 401 { ok: false, code: 'E1.1' } | 429 { ok: false, message }
 *   POST /api/auth/logout              -> logout                204
 *   GET  /api/auth/recovery/questions  -> getRecoveryQuestions  200 { questions: [{ id, text }], lockedUntil }
 *   POST /api/auth/recovery/verify     -> verifyRecoveryAnswers 200 { ok: true, resetToken } | 401 { ok: false, attemptsLeft, lockedUntil }
 *   POST /api/auth/recovery/reset      -> resetPassword         200 { ok: true } | 400 { ok: false, message }
 *   PUT  /api/auth/password            -> changePassword        204 | 400 { ok: false, message, field } | 429 { ok: false, message }
 *   PUT  /api/auth/profile             -> updateProfile         204 | 400 { ok: false, message }
 *   PUT  /api/preferences/theme        -> setThemePreference    204 | 401 without a session | 400 bad value
 */
const API_BASE = '/api'

interface JsonResponse {
  status: number
  data: unknown
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isThemePreference = (value: unknown): value is ThemePreference =>
  value === 'system' || value === 'light' || value === 'dark'

const messageOf = (data: unknown): string | null =>
  isRecord(data) && typeof data.message === 'string' ? data.message : null

async function request(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<JsonResponse> {
  const label = `${method} ${API_BASE}${path}`
  // FormData (file uploads) sets its own multipart Content-Type.
  const form = body instanceof FormData
  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      credentials: 'same-origin',
      headers:
        body === undefined || form
          ? { Accept: 'application/json' }
          : { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : form ? body : JSON.stringify(body),
      signal,
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new Error(`Could not reach the server (${label}). Check your connection and try again.`, {
      cause: error,
    })
  }

  const data: unknown = response.status === 204 ? null : await response.json().catch(() => null)
  // 503 carries a message for the user (for example: photo reading is not installed).
  if (response.status === 503 && messageOf(data)) throw new Error(messageOf(data) ?? '')
  if (response.status >= 500) {
    throw new Error(`The server failed to handle ${label} (HTTP ${response.status}). Try again shortly.`)
  }
  return { status: response.status, data }
}

const unexpected = (path: string, { status, data }: JsonResponse): Error =>
  new Error(messageOf(data) ?? `Unexpected response from ${API_BASE}${path} (HTTP ${status}).`)

const lockedUntilOf = (data: Record<string, unknown>): string | null =>
  typeof data.lockedUntil === 'string' ? data.lockedUntil : null

/**
 * Requests a JSON payload the frontend trusts structurally (Hub reads). A 401
 * means the session ended, so the caller can send the user back to Login.
 */
async function expectJson(method: string, path: string, body?: unknown): Promise<unknown> {
  const result = await request(method, path, body)
  if (result.status === 401) throw new SessionExpiredError()
  if (result.status !== 200 || !isRecord(result.data)) throw unexpected(path, result)
  return result.data
}

export const httpApi: Api = {
  async getSession(): Promise<Session> {
    const path = '/auth/session'
    const result = await request('GET', path)
    if (result.status !== 200 || !isRecord(result.data)) throw unexpected(path, result)
    const u = result.data.user
    const user: SessionUser | null =
      isRecord(u) && typeof u.username === 'string' && Array.isArray(u.permissions)
        ? {
            username: u.username,
            displayName: typeof u.display_name === 'string' ? u.display_name : u.username,
            role: typeof u.role === 'string' ? u.role : '',
            permissions: u.permissions.filter((p): p is string => typeof p === 'string'),
          }
        : null
    return {
      authenticated: result.data.authenticated === true,
      theme: isThemePreference(result.data.theme) ? result.data.theme : null,
      user,
    }
  },

  async login(username, password) {
    const path = '/auth/login'
    const result = await request('POST', path, { username, password })
    if (result.status === 200) return { ok: true }
    if (result.status === 401) return { ok: false, code: 'E1.1' }
    if (result.status === 429) return { ok: false, code: 'THROTTLED', message: messageOf(result.data) ?? 'Too many attempts. Try again later.' }
    throw unexpected(path, result)
  },

  async logout() {
    const path = '/auth/logout'
    const result = await request('POST', path)
    if (result.status !== 204 && result.status !== 200) throw unexpected(path, result)
  },

  async getRecoveryQuestions(username) {
    const path = '/auth/recovery/questions'
    const result = await request('GET', `${path}?username=${encodeURIComponent(username)}`)
    if (result.status !== 200 || !isRecord(result.data) || !Array.isArray(result.data.questions)) {
      throw unexpected(path, result)
    }
    const questions: RecoveryQuestion[] = result.data.questions
      .filter(isRecord)
      .map((q) => ({ id: String(q.id), text: String(q.text) }))
    return { questions, lockedUntil: lockedUntilOf(result.data) }
  },

  async verifyRecoveryAnswers(username, answers) {
    const path = '/auth/recovery/verify'
    const result = await request('POST', path, { username, answers })
    const { data } = result
    if (result.status === 200 && isRecord(data) && typeof data.resetToken === 'string') {
      return { ok: true, resetToken: data.resetToken }
    }
    if (result.status === 401 && isRecord(data)) {
      return {
        ok: false,
        attemptsLeft: typeof data.attemptsLeft === 'number' ? data.attemptsLeft : 0,
        lockedUntil: lockedUntilOf(data),
      }
    }
    throw unexpected(path, result)
  },

  async changePassword(currentPassword, newPassword) {
    const path = '/auth/password'
    const result = await request('PUT', path, { current_password: currentPassword, new_password: newPassword })
    if (result.status === 204 || result.status === 200) return { ok: true }
    if (result.status === 401) throw new SessionExpiredError()
    if (result.status === 429) return { ok: false, code: 'THROTTLED', message: messageOf(result.data) ?? 'Too many attempts. Try again later.' }
    if (result.status === 400 && isRecord(result.data)) {
      const field = result.data.field === 'current_password' || result.data.field === 'new_password' ? result.data.field : null
      return { ok: false, code: 'INVALID', field, message: messageOf(result.data) ?? 'The password could not be changed.' }
    }
    throw unexpected(path, result)
  },

  async saveRecoveryQuestions(questions) {
    const result = await request('PUT', '/auth/recovery/questions', { questions })
    if (result.status === 401) throw new SessionExpiredError()
    if (result.status !== 200 || !isRecord(result.data) || !Array.isArray(result.data.questions)) {
      throw new ApiError(result.status, isRecord(result.data) ? result.data : {})
    }
    return result.data.questions.filter(isRecord).map((q) => ({ id: String(q.id), text: String(q.text) }))
  },

  async resetPassword(resetToken, newPassword) {
    const path = '/auth/recovery/reset'
    const result = await request('POST', path, { resetToken, newPassword })
    if (result.status === 200) return { ok: true }
    if (result.status === 400) {
      return { ok: false, message: messageOf(result.data) ?? 'The password could not be reset. Start again.' }
    }
    throw unexpected(path, result)
  },

  async getTerms() {
    return (await expectJson('GET', '/terms')) as TermList
  },

  async selectWorkspaceTerm(termId) {
    return (await expectJson('PUT', '/workspace/term', { termId })) as TermList & { archivedCount: number }
  },

  async getDashboardSummary() {
    return (await expectJson('GET', '/dashboard/summary')) as DashboardSummary
  },

  async config(method, path, body, signal) {
    const result = await request(method, `/config/${path}`, body, signal)
    if (result.status === 401) throw new SessionExpiredError()
    if (result.status >= 400) throw new ApiError(result.status, isRecord(result.data) ? result.data : {})
    return result.status === 204 ? undefined : result.data
  },

  async schedule(method, path, body) {
    const result = await request(method, path ? `/schedule/${path}` : '/schedule', body)
    if (result.status === 401) throw new SessionExpiredError()
    if (result.status >= 400) throw new ApiError(result.status, isRecord(result.data) ? result.data : {})
    return result.data
  },

  async updateProfile(displayName) {
    const path = '/auth/profile'
    const result = await request('PUT', path, { display_name: displayName })
    if (result.status === 204 || result.status === 200) return
    if (result.status === 400) throw new Error(messageOf(result.data) ?? 'Enter a name of 1 to 60 characters.')
    throw unexpected(path, result)
  },

  // Unused by the light-only UI; kept for contract parity.
  async setThemePreference(theme) {
    const path = '/preferences/theme'
    const result = await request('PUT', path, { theme })
    if (result.status === 204 || result.status === 200) return
    if (result.status === 401) throw new Error('Not authenticated')
    throw unexpected(path, result)
  },
}
