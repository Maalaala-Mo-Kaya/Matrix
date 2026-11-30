/** A refused request: validation (400, with the field), conflict (409) or not found (404). */
export class ApiError extends Error {
  readonly status: number
  readonly field?: string
  readonly code?: string
  readonly data: Record<string, unknown>

  constructor(status: number, data: Record<string, unknown>) {
    super(typeof data.message === 'string' ? data.message : `Request failed (HTTP ${status}).`)
    this.name = 'ApiError'
    this.status = status
    this.field = typeof data.field === 'string' ? data.field : undefined
    this.code = typeof data.code === 'string' ? data.code : undefined
    this.data = data
  }
}

/** Window event fired whenever a protected call finds the session gone; the app shell returns to Login. */
export const SESSION_EXPIRED_EVENT = 'matrix:session-expired'

/** Thrown by a protected API call when the session is gone (HTTP 401). */
export class SessionExpiredError extends Error {
  constructor() {
    super('Your session has ended. Sign in again.')
    this.name = 'SessionExpiredError'
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
  }
}
