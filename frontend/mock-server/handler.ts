// DEV ONLY: the mock REST API as a pure function over a Db snapshot.
// It mirrors src/shared/api/mock/mockApi.ts and the planned FastAPI contract.
// No I/O happens here: the Vite plugin loads the Db, calls handleApiRequest,
// saves `next` when it is not null and writes `response` to the socket.

import { randomBytes } from 'node:crypto'
import { validateNewPassword } from '../src/shared/lib/password.ts'
import { routeConfig } from './configRouter.ts'
import { routeSchedule } from './schedule.ts'
import { dashboardSummary, listTerms, selectWorkspaceTerm } from './school.ts'
import {
  isThemePreference,
  MAX_QUESTIONS,
  MAX_RECOVERY_ATTEMPTS,
  MIN_QUESTIONS,
  RECOVERY_LOCK_MS,
  RESET_TOKEN_TTL_MS,
  SESSION_COOKIE,
  type Db,
  type SecurityQuestionRow,
} from './schema.ts'

export interface ApiRequest {
  method: string
  /** Path without the query string, for example `/api/auth/login`. */
  path: string
  /** Raw `Cookie` header, if any. */
  cookie?: string
  /** Parsed JSON body, or undefined when the request had none. */
  body?: unknown
}

export interface ApiResponse {
  status: number
  /** JSON body; omitted for 204. */
  body?: unknown
  /** Value for a `Set-Cookie` header. */
  setCookie?: string
}

export interface ApiResult {
  response: ApiResponse
  /** The updated database, or null when nothing changed. */
  next: Db | null
}

export interface HandlerContext {
  /** Current time in ms. Injected so tests can move the clock. */
  now: number
  /** Random id generator for sessions and reset tokens. */
  randomId: () => string
}

const defaultContext = (): HandlerContext => ({
  now: Date.now(),
  randomId: () => randomBytes(32).toString('base64url'),
})

const COOKIE_BASE = `${SESSION_COOKIE}=`
const COOKIE_ATTRIBUTES = 'Path=/; HttpOnly; SameSite=Strict'

const json = (status: number, body: unknown, next: Db | null = null, setCookie?: string): ApiResult => ({
  response: { status, body, ...(setCookie ? { setCookie } : {}) },
  next,
})
const noContent = (next: Db | null = null, setCookie?: string): ApiResult => ({
  response: { status: 204, ...(setCookie ? { setCookie } : {}) },
  next,
})
const badRequest = (message: string) => json(400, { ok: false, message })
const unauthorized = () => json(401, { ok: false, message: 'Not authenticated' })

const normalizeAnswer = (value: string) => value.trim().toLowerCase()
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const nonEmptyString = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''

export function readSessionId(cookieHeader: string | undefined): string | null {
  if (!cookieHeader) return null
  for (const part of cookieHeader.split(';')) {
    const [name, ...rest] = part.trim().split('=')
    if (name === SESSION_COOKIE) return decodeURIComponent(rest.join('='))
  }
  return null
}

const hasSession = (db: Db, req: ApiRequest) => {
  const id = readSessionId(req.cookie)
  return id !== null && db.sessions.some((session) => session.id === id)
}

/**
 * Returns the recovery state with an expired lock cleared (and the attempt
 * counter reset), plus whether anything changed.
 */
function settleLock(db: Db, now: number): { db: Db; changed: boolean } {
  const until = db.recovery_state.locked_until
  if (until === null || new Date(until).getTime() > now) return { db, changed: false }
  return { db: { ...db, recovery_state: { attempts: 0, locked_until: null } }, changed: true }
}

const withoutExpiredTokens = (db: Db, now: number): Db => ({
  ...db,
  reset_tokens: db.reset_tokens.filter((t) => new Date(t.expires_at).getTime() > now),
})

type Route = (req: ApiRequest, db: Db, ctx: HandlerContext) => ApiResult

const getSession: Route = (req, db) =>
  json(200, { authenticated: hasSession(db, req), theme: db.admin_account.theme })

const login: Route = (req, db, ctx) => {
  const password = isRecord(req.body) ? req.body.password : undefined
  if (typeof password !== 'string') return badRequest('Body must be { "password": string }.')
  if (password !== db.admin_account.password) return json(401, { ok: false, code: 'E1.1' })

  const id = ctx.randomId()
  const next: Db = {
    ...db,
    sessions: [...db.sessions, { id, created_at: new Date(ctx.now).toISOString() }],
  }
  return json(200, { ok: true }, next, `${COOKIE_BASE}${id}; ${COOKIE_ATTRIBUTES}`)
}

const logout: Route = (req, db) => {
  const id = readSessionId(req.cookie)
  const clearCookie = `${COOKIE_BASE}; ${COOKIE_ATTRIBUTES}; Max-Age=0`
  if (id === null || !db.sessions.some((s) => s.id === id)) return noContent(null, clearCookie)
  return noContent({ ...db, sessions: db.sessions.filter((s) => s.id !== id) }, clearCookie)
}

const getQuestions: Route = (_req, db, ctx) => {
  const settled = settleLock(db, ctx.now)
  return json(
    200,
    {
      // Answers never leave the server.
      questions: settled.db.security_questions.map(({ id, text }) => ({ id, text })),
      lockedUntil: settled.db.recovery_state.locked_until,
    },
    settled.changed ? settled.db : null,
  )
}

const verifyAnswers: Route = (req, db, ctx) => {
  const answers = isRecord(req.body) ? req.body.answers : undefined
  if (!Array.isArray(answers) || !answers.every((a) => isRecord(a) && typeof a.id === 'string' && typeof a.answer === 'string')) {
    return badRequest('Body must be { "answers": [{ "id": string, "answer": string }] }.')
  }
  const given = answers as { id: string; answer: string }[]

  const settled = settleLock(db, ctx.now)
  const current = settled.db
  const lockedUntil = current.recovery_state.locked_until
  if (lockedUntil !== null) {
    return json(401, { ok: false, attemptsLeft: 0, lockedUntil }, settled.changed ? current : null)
  }

  const allCorrect =
    current.security_questions.length > 0 &&
    current.security_questions.every((question) => {
      const match = given.find((a) => a.id === question.id)
      return match !== undefined && normalizeAnswer(match.answer) === normalizeAnswer(question.answer)
    })

  if (allCorrect) {
    const token = ctx.randomId()
    const pruned = withoutExpiredTokens(current, ctx.now)
    const next: Db = {
      ...pruned,
      recovery_state: { attempts: 0, locked_until: null },
      reset_tokens: [
        ...pruned.reset_tokens,
        { token, expires_at: new Date(ctx.now + RESET_TOKEN_TTL_MS).toISOString() },
      ],
    }
    return json(200, { ok: true, resetToken: token }, next)
  }

  const attempts = current.recovery_state.attempts + 1
  if (attempts >= MAX_RECOVERY_ATTEMPTS) {
    const until = new Date(ctx.now + RECOVERY_LOCK_MS).toISOString()
    const next: Db = { ...current, recovery_state: { attempts: 0, locked_until: until } }
    return json(401, { ok: false, attemptsLeft: 0, lockedUntil: until }, next)
  }
  const next: Db = { ...current, recovery_state: { attempts, locked_until: null } }
  return json(401, { ok: false, attemptsLeft: MAX_RECOVERY_ATTEMPTS - attempts, lockedUntil: null }, next)
}

const resetPassword: Route = (req, db, ctx) => {
  const body = isRecord(req.body) ? req.body : {}
  const { resetToken, newPassword } = body
  if (typeof resetToken !== 'string' || typeof newPassword !== 'string') {
    return badRequest('Body must be { "resetToken": string, "newPassword": string }.')
  }

  const pruned = withoutExpiredTokens(db, ctx.now)
  if (!pruned.reset_tokens.some((t) => t.token === resetToken)) {
    return json(
      400,
      { ok: false, message: 'This reset link is no longer valid. Start again.' },
      pruned.reset_tokens.length !== db.reset_tokens.length ? pruned : null,
    )
  }

  // A weak password keeps the token, so the user can retry without re-answering.
  const problem = validateNewPassword(newPassword)
  if (problem) return badRequest(problem)

  const next: Db = {
    ...pruned,
    admin_account: { ...pruned.admin_account, password: newPassword },
    reset_tokens: pruned.reset_tokens.filter((t) => t.token !== resetToken), // a token works once
    sessions: [], // a new password signs out every existing session
  }
  return json(200, { ok: true }, next)
}

const setTheme: Route = (req, db) => {
  if (!hasSession(db, req)) return unauthorized()
  const theme = isRecord(req.body) ? req.body.theme : undefined
  if (!isThemePreference(theme)) return badRequest('Theme must be "system", "light" or "dark".')
  return noContent({ ...db, admin_account: { ...db.admin_account, theme } })
}

/** Not wired into the UI yet: backs the future Configuration editor. */
const replaceQuestions: Route = (req, db, ctx) => {
  if (!hasSession(db, req)) return unauthorized()
  const questions = isRecord(req.body) ? req.body.questions : undefined
  if (!Array.isArray(questions) || questions.length < MIN_QUESTIONS || questions.length > MAX_QUESTIONS) {
    return badRequest(`Provide between ${MIN_QUESTIONS} and ${MAX_QUESTIONS} questions.`)
  }

  const rows: SecurityQuestionRow[] = []
  for (const item of questions) {
    if (!isRecord(item) || !nonEmptyString(item.text) || !nonEmptyString(item.answer)) {
      return badRequest('Every question needs a non-empty "text" and "answer".')
    }
    if (item.id !== undefined && !nonEmptyString(item.id)) return badRequest('"id" must be a non-empty string.')
    const id = typeof item.id === 'string' ? item.id.trim() : `q-${ctx.randomId().slice(0, 12)}`
    if (rows.some((row) => row.id === id)) return badRequest(`Duplicate question id "${id}".`)
    rows.push({ id, text: item.text.trim(), answer: item.answer.trim() })
  }

  const next: Db = {
    ...db,
    security_questions: rows,
    // New questions start a fresh recovery window and invalidate pending resets.
    recovery_state: { attempts: 0, locked_until: null },
    reset_tokens: [],
  }
  return json(200, { ok: true, questions: rows.map(({ id, text }) => ({ id, text })) }, next)
}

// ---------- Dashboard Hub (flowchart pages 03 and 05) ----------

const getTerms: Route = (req, db) => {
  if (!hasSession(db, req)) return unauthorized()
  return json(200, listTerms(db))
}

const putWorkspaceTerm: Route = (req, db) => {
  if (!hasSession(db, req)) return unauthorized()
  const termId = isRecord(req.body) ? req.body.termId : undefined
  if (!nonEmptyString(termId)) return badRequest('Body must be { "termId": string }.')
  const result = selectWorkspaceTerm(db, termId)
  if (!result.ok) return json(404, { ok: false, message: result.message })
  const next: Db | null = result.next ? { ...db, ...result.next } : null
  return json(200, { ...listTerms(next ?? db), archivedCount: result.archivedCount }, next)
}

const getDashboardSummary: Route = (req, db) => {
  if (!hasSession(db, req)) return unauthorized()
  return json(200, dashboardSummary(db))
}

const ROUTES: Record<string, Route> = {
  'GET /api/terms': getTerms,
  'PUT /api/workspace/term': putWorkspaceTerm,
  'GET /api/dashboard/summary': getDashboardSummary,
  'GET /api/auth/session': getSession,
  'POST /api/auth/login': login,
  'POST /api/auth/logout': logout,
  'GET /api/auth/recovery/questions': getQuestions,
  'PUT /api/auth/recovery/questions': replaceQuestions,
  'POST /api/auth/recovery/verify': verifyAnswers,
  'POST /api/auth/recovery/reset': resetPassword,
  'PUT /api/preferences/theme': setTheme,
}

const KNOWN_PATHS = new Set(Object.keys(ROUTES).map((key) => key.split(' ')[1]))

/** Configuration (flowchart 04–17A): session-checked, then the shared pure router. */
function configRoute(req: ApiRequest, path: string, db: Db, ctx: HandlerContext): ApiResult {
  if (!hasSession(db, req)) return unauthorized()
  const result = routeConfig(req.method, path.slice('/api/config/'.length), req.body, db, () => ctx.randomId().slice(0, 10))
  const next: Db | null = result.next ? { ...db, ...result.next } : null
  return result.status === 204 ? noContent(next) : json(result.status, result.body, next)
}

/** Generate Schedule (flowchart 18 to 20): session-checked, then the shared pure router. */
function scheduleRoute(req: ApiRequest, path: string, db: Db, ctx: HandlerContext): ApiResult {
  if (!hasSession(db, req)) return unauthorized()
  const result = routeSchedule(req.method, path.slice('/api/schedule'.length), req.body, db, () => ctx.randomId().slice(0, 10), ctx.now)
  const next: Db | null = result.next ? { ...db, ...result.next } : null
  return json(result.status, result.body, next)
}

export function handleApiRequest(req: ApiRequest, db: Db, ctx: HandlerContext = defaultContext()): ApiResult {
  const path = req.path.length > 1 ? req.path.replace(/\/+$/, '') : req.path
  if (path.startsWith('/api/config/')) return configRoute(req, path, db, ctx)
  if (path === '/api/schedule' || path.startsWith('/api/schedule/')) return scheduleRoute(req, path, db, ctx)
  const route = ROUTES[`${req.method.toUpperCase()} ${path}`]
  if (route) return route(req, db, ctx)
  if (KNOWN_PATHS.has(path)) return json(405, { ok: false, message: `${req.method} is not allowed on ${path}.` })
  return json(404, { ok: false, message: `No mock route for ${req.method} ${path}.` })
}
