export type ThemePreference = 'system' | 'light' | 'dark'

export interface Session {
  authenticated: boolean
  theme: ThemePreference | null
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
  login(password: string): Promise<{ ok: true } | { ok: false; code: 'E1.1' }>
  logout(): Promise<void>
  getRecoveryQuestions(): Promise<{ questions: RecoveryQuestion[]; lockedUntil: string | null }>
  verifyRecoveryAnswers(
    answers: RecoveryAnswer[],
  ): Promise<{ ok: true; resetToken: string } | { ok: false; attemptsLeft: number; lockedUntil: string | null }>
  resetPassword(resetToken: string, newPassword: string): Promise<{ ok: true } | { ok: false; message: string }>
  /** Rejects when there is no session. */
  setThemePreference(theme: ThemePreference): Promise<void>
}
