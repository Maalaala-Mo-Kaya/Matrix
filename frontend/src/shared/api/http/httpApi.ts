import type { AuthApi } from '../types'

const notImplemented = (): never => {
  throw new Error('httpApi: not implemented')
}

/**
 * Planned REST contract (Phase 1 backend):
 *   GET  /api/auth/session             -> getSession
 *   POST /api/auth/login               -> login
 *   POST /api/auth/logout              -> logout
 *   GET  /api/auth/recovery/questions  -> getRecoveryQuestions
 *   POST /api/auth/recovery/verify     -> verifyRecoveryAnswers
 *   POST /api/auth/recovery/reset      -> resetPassword
 *   PUT  /api/preferences/theme        -> setThemePreference
 */
export const httpApi: AuthApi = {
  getSession: notImplemented,
  login: notImplemented,
  logout: notImplemented,
  getRecoveryQuestions: notImplemented,
  verifyRecoveryAnswers: notImplemented,
  resetPassword: notImplemented,
  setThemePreference: notImplemented,
}
