import { describe, expect, it } from 'vitest'
import { handleApiRequest, readSessionId, type ApiRequest, type HandlerContext } from './handler.ts'
import { EMPTY_SCHOOL, RECOVERY_LOCK_MS, RESET_TOKEN_TTL_MS, type Db } from './schema.ts'

// Test-only values: never the real seed, so tests don't depend on (or reveal) dev data.
const PASSWORD = 'Test-Pass-123'
const makeDb = (): Db => ({
  ...EMPTY_SCHOOL,
  admin_account: { password: PASSWORD, theme: null },
  security_questions: [
    { id: 'q1', text: 'First?', answer: 'Alpha' },
    { id: 'q2', text: 'Second?', answer: 'Beta' },
  ],
  recovery_state: { attempts: 0, locked_until: null },
  sessions: [],
  reset_tokens: [],
})

const T0 = Date.parse('2026-11-30T00:00:00Z')
let counter = 0
const ctx = (now = T0): HandlerContext => ({ now, randomId: () => `id-${++counter}` })

/** Runs a request and returns the response plus the db after it (unchanged when next is null). */
function call(db: Db, req: ApiRequest, now = T0) {
  const { response, next } = handleApiRequest(req, db, ctx(now))
  return { response, db: next ?? db, changed: next !== null }
}

function loggedIn(db = makeDb()) {
  const { response, db: after } = call(db, { method: 'POST', path: '/api/auth/login', body: { password: PASSWORD } })
  const id = readSessionId(response.setCookie?.split(';')[0])
  return { db: after, cookie: `matrix_session=${id}` }
}

const wrong = [
  { id: 'q1', answer: 'nope' },
  { id: 'q2', answer: 'nope' },
]
const right = [
  { id: 'q1', answer: '  alpha ' },
  { id: 'q2', answer: 'BETA' },
]

describe('mock API: login and session', () => {
  it('logs in with the right password and sets an HttpOnly, SameSite=Strict cookie', () => {
    const { response, db } = call(makeDb(), { method: 'POST', path: '/api/auth/login', body: { password: PASSWORD } })
    expect(response.status).toBe(200)
    expect(response.setCookie).toMatch(/^matrix_session=[^;]+; Path=\/; HttpOnly; SameSite=Strict$/)
    expect(db.sessions).toHaveLength(1)
  })

  it('rejects a wrong password with E1.1 and creates no session', () => {
    const { response, changed } = call(makeDb(), { method: 'POST', path: '/api/auth/login', body: { password: 'x' } })
    expect(response).toEqual({ status: 401, body: { ok: false, code: 'E1.1' } })
    expect(changed).toBe(false)
  })

  it('reports the session and clears it on logout', () => {
    const { db, cookie } = loggedIn()
    expect(call(db, { method: 'GET', path: '/api/auth/session', cookie }).response.body).toMatchObject({ authenticated: true })
    const out = call(db, { method: 'POST', path: '/api/auth/logout', cookie })
    expect(out.response.status).toBe(204)
    expect(out.response.setCookie).toContain('Max-Age=0')
    expect(out.db.sessions).toHaveLength(0)
  })
})

describe('mock API: recovery', () => {
  it('never sends answers with the questions', () => {
    const { response } = call(makeDb(), { method: 'GET', path: '/api/auth/recovery/questions' })
    expect(response.body).toEqual({
      questions: [
        { id: 'q1', text: 'First?' },
        { id: 'q2', text: 'Second?' },
      ],
      lockedUntil: null,
    })
    expect(JSON.stringify(response.body)).not.toMatch(/alpha|beta/i)
  })

  it('locks for 5 minutes after 3 wrong attempts, then unlocks and resets attempts', () => {
    let db = makeDb()
    const verify = (answers: typeof wrong, now = T0) => {
      const out = call(db, { method: 'POST', path: '/api/auth/recovery/verify', body: { answers } }, now)
      db = out.db
      return out.response
    }
    expect(verify(wrong).body).toMatchObject({ ok: false, attemptsLeft: 2, lockedUntil: null })
    expect(verify(wrong).body).toMatchObject({ attemptsLeft: 1 })
    const locked = verify(wrong)
    const until = new Date(T0 + RECOVERY_LOCK_MS).toISOString()
    expect(locked.body).toEqual({ ok: false, attemptsLeft: 0, lockedUntil: until })

    // Even the right answers fail while locked.
    expect(verify(right, T0 + 1000).body).toMatchObject({ ok: false, lockedUntil: until })

    // After the lock expires, the right answers work and the counter is clear.
    expect(verify(right, T0 + RECOVERY_LOCK_MS + 1).body).toMatchObject({ ok: true })
    expect(db.recovery_state).toEqual({ attempts: 0, locked_until: null })
  })

  it('accepts answers ignoring case and surrounding spaces, and the reset token works once', () => {
    const verified = call(makeDb(), { method: 'POST', path: '/api/auth/recovery/verify', body: { answers: right } })
    const token = (verified.response.body as { resetToken: string }).resetToken
    const reset = (db: Db) =>
      call(db, { method: 'POST', path: '/api/auth/recovery/reset', body: { resetToken: token, newPassword: 'NewPass-456' } })

    const first = reset(verified.db)
    expect(first.response).toEqual({ status: 200, body: { ok: true } })
    expect(first.db.admin_account.password).toBe('NewPass-456')

    const second = reset(first.db)
    expect(second.response.status).toBe(400)
  })

  it('rejects an expired reset token', () => {
    const verified = call(makeDb(), { method: 'POST', path: '/api/auth/recovery/verify', body: { answers: right } })
    const token = (verified.response.body as { resetToken: string }).resetToken
    const late = call(
      verified.db,
      { method: 'POST', path: '/api/auth/recovery/reset', body: { resetToken: token, newPassword: 'NewPass-456' } },
      T0 + RESET_TOKEN_TTL_MS + 1,
    )
    expect(late.response.status).toBe(400)
    expect(late.db.admin_account.password).toBe(PASSWORD)
  })

  it('rejects a weak password but keeps the token for a retry', () => {
    const verified = call(makeDb(), { method: 'POST', path: '/api/auth/recovery/verify', body: { answers: right } })
    const token = (verified.response.body as { resetToken: string }).resetToken
    const weak = call(verified.db, { method: 'POST', path: '/api/auth/recovery/reset', body: { resetToken: token, newPassword: 'short' } })
    expect(weak.response.status).toBe(400)
    expect(weak.db.reset_tokens.some((t) => t.token === token)).toBe(true)
  })
})

describe('mock API: protected routes', () => {
  it('refuses to save the theme without a session, and saves it with one', () => {
    expect(call(makeDb(), { method: 'PUT', path: '/api/preferences/theme', body: { theme: 'dark' } }).response.status).toBe(401)
    const { db, cookie } = loggedIn()
    const saved = call(db, { method: 'PUT', path: '/api/preferences/theme', cookie, body: { theme: 'dark' } })
    expect(saved.response.status).toBe(204)
    expect(saved.db.admin_account.theme).toBe('dark')
    expect(call(db, { method: 'PUT', path: '/api/preferences/theme', cookie, body: { theme: 'neon' } }).response.status).toBe(400)
  })

  it('needs a session to replace the security questions, and validates them', () => {
    const body = { questions: [{ text: 'New?', answer: 'Yes' }] }
    expect(call(makeDb(), { method: 'PUT', path: '/api/auth/recovery/questions', body }).response.status).toBe(401)

    const { db, cookie } = loggedIn()
    const ok = call(db, { method: 'PUT', path: '/api/auth/recovery/questions', cookie, body })
    expect(ok.response.status).toBe(200)
    expect(ok.db.security_questions).toHaveLength(1)
    expect(JSON.stringify(ok.response.body)).not.toContain('Yes')

    const empty = call(db, { method: 'PUT', path: '/api/auth/recovery/questions', cookie, body: { questions: [] } })
    expect(empty.response.status).toBe(400)
  })

  it('returns 404 for unknown paths and 405 for the wrong method', () => {
    expect(call(makeDb(), { method: 'GET', path: '/api/nope' }).response.status).toBe(404)
    expect(call(makeDb(), { method: 'DELETE', path: '/api/auth/login' }).response.status).toBe(405)
  })
})
