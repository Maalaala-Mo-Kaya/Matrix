import type { PasswordStrength } from '@/shared/lib'

const STYLES: Record<PasswordStrength, { label: string; color: string }> = {
  weak: { label: 'Weak', color: 'text-danger' },
  fair: { label: 'Fair', color: 'text-warn' },
  strong: { label: 'Strong', color: 'text-ok' },
}

/** "Password strength: Strong" helper line, colored red, amber or green. */
export function StrengthMeter({ strength }: { strength: PasswordStrength }) {
  const { label, color } = STYLES[strength]
  return (
    <span aria-live="polite">
      Password strength: <strong className={`font-semibold ${color}`}>{label}</strong>
    </span>
  )
}
