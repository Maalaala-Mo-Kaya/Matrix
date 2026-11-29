export type PasswordStrength = 'weak' | 'fair' | 'strong'

export const MIN_PASSWORD_LENGTH = 8
const STRONG_PASSWORD_LENGTH = 12

const hasLetter = (value: string) => /[A-Za-z]/.test(value)
const hasNumber = (value: string) => /\d/.test(value)
const hasSymbol = (value: string) => /[^A-Za-z0-9\s]/.test(value)
const hasMixedCase = (value: string) => /[a-z]/.test(value) && /[A-Z]/.test(value)

/**
 * Weak: under 8 characters (or missing a letter or a number).
 * Fair: 8+ characters with letters and numbers.
 * Strong: 12+ characters with letters, numbers and a symbol or mixed case.
 */
export function getPasswordStrength(value: string): PasswordStrength {
  if (value.length < MIN_PASSWORD_LENGTH || !hasLetter(value) || !hasNumber(value)) return 'weak'
  if (value.length >= STRONG_PASSWORD_LENGTH && (hasSymbol(value) || hasMixedCase(value))) return 'strong'
  return 'fair'
}

/** Returns an error message, or null when the password meets the rules. */
export function validateNewPassword(value: string): string | null {
  if (value.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`
  if (!hasLetter(value) || !hasNumber(value)) return 'Include at least one letter and one number.'
  return null
}

export function validateConfirmation(password: string, confirmation: string): string | null {
  return password === confirmation ? null : 'Passwords do not match.'
}
