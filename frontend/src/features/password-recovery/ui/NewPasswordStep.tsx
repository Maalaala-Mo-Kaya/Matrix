import { useState, type FormEvent } from 'react'
import { api } from '@/shared/api'
import { getPasswordStrength, validateConfirmation, validateNewPassword } from '@/shared/lib'
import { Button, PasswordInput, StrengthMeter } from '@/shared/ui'

interface NewPasswordStepProps {
  resetToken: string
  onDone: () => void
}

/** Step 2: choose a new password that meets the rules and matches its confirmation. */
export function NewPasswordStep({ resetToken, onDone }: NewPasswordStepProps) {
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextPasswordError = validateNewPassword(password)
    const nextConfirmError = validateConfirmation(password, confirmation)
    setPasswordError(nextPasswordError)
    setConfirmError(nextConfirmError)
    setFormError(null)
    if (nextPasswordError || nextConfirmError) return

    setSubmitting(true)
    try {
      const result = await api.resetPassword(resetToken, password)
      if (result.ok) return onDone()
      setFormError(result.message)
    } catch {
      setFormError('Something went wrong. Try again.')
    }
    setSubmitting(false)
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {formError && (
        <p role="alert" className="text-sm text-danger">
          {formError}
        </p>
      )}
      <PasswordInput
        label="New password"
        autoComplete="new-password"
        autoFocus
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={passwordError}
        hint={password ? <StrengthMeter strength={getPasswordStrength(password)} /> : undefined}
      />
      <PasswordInput
        label="Confirm password"
        autoComplete="new-password"
        value={confirmation}
        onChange={(event) => setConfirmation(event.target.value)}
        error={confirmError}
      />
      <Button type="submit" size="lg" fullWidth loading={submitting}>
        Reset password
      </Button>
    </form>
  )
}
