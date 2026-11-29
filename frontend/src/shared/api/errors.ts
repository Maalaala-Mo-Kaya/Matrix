/** Thrown by a protected API call when the session is gone (HTTP 401). */
export class SessionExpiredError extends Error {
  constructor() {
    super('Your session has ended. Sign in again.')
    this.name = 'SessionExpiredError'
  }
}
