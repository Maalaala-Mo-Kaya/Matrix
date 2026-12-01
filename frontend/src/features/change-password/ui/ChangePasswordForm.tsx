import { useRef, useState, type FormEvent } from 'react'
import { api } from '@/shared/api'
import { getPasswordStrength, MIN_PASSWORD_LENGTH, validateConfirmation, validateNewPassword } from '@/shared/lib'
import { Button, PasswordInput, StrengthMeter, useToast } from '@/shared/ui'

type FieldKey = 'current' | 'next' | 'confirm'
type Errors = Partial<Record<FieldKey, string>>

const FIELD_ORDER: FieldKey[] = ['current', 'next', 'confirm']

/** Change the signed-in administrator's password. Other sessions are signed out by the server. */
export function ChangePasswordForm() {
  const toast = useToast()
  const currentRef = useRef<HTMLInputElement>(null)
  const nextRef = useRef<HTMLInputElement>(null)
  const confirmRef = useRef<HTMLInputElement>(null)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  /** Shows the errors and moves focus to the first field that has one. */
  function showErrors(found: Errors, general: string | null = null) {
    setErrors(found)
    setFormError(general)
    const first = FIELD_ORDER.find((key) => found[key])
    if (first === 'current') currentRef.current?.focus()
    else if (first === 'next') nextRef.current?.focus()
    else if (first === 'confirm') confirmRef.current?.focus()
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const found: Errors = {}
    if (!current) found.current = 'Enter your current password.'
    if (!next) found.next = 'Enter a new password.'
    else {
      const policy = validateNewPassword(next)
      if (policy) found.next = policy
    }
    if (!confirm) found.confirm = 'Confirm the new password.'
    else {
      const mismatch = validateConfirmation(next, confirm)
      if (mismatch) found.confirm = mismatch
    }
    if (Object.keys(found).length > 0) return showErrors(found)
    showErrors({})

    setSubmitting(true)
    try {
      const result = await api.changePassword(current, next)
      if (result.ok) {
        setCurrent('')
        setNext('')
        setConfirm('')
        toast.success('Password changed. Other sessions were signed out.')
      } else if (result.code === 'THROTTLED') {
        showErrors({}, result.message)
      } else if (result.field === 'current_password') {
        showErrors({ current: result.message })
      } else if (result.field === 'new_password') {
        showErrors({ next: result.message })
      } else {
        showErrors({}, result.message)
      }
    } catch {
      showErrors({}, 'Something went wrong. Try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="max-w-md space-y-5">
      {formError && (
        <p role="alert" className="rounded-xl bg-brand-red-soft px-4 py-2 text-sm text-danger">
          {formError}
        </p>
      )}
      <PasswordInput
        ref={currentRef}
        label="Current password"
        autoComplete="current-password"
        value={current}
        onChange={(e) => setCurrent(e.target.value)}
        error={errors.current}
      />
      <PasswordInput
        ref={nextRef}
        label="New password"
        autoComplete="new-password"
        value={next}
        onChange={(e) => setNext(e.target.value)}
        error={errors.next}
        hint={
          <>
            <span className="block">Use at least {MIN_PASSWORD_LENGTH} characters, with at least one letter and one number.</span>
            {next && <StrengthMeter strength={getPasswordStrength(next)} />}
          </>
        }
      />
      <PasswordInput
        ref={confirmRef}
        label="Confirm new password"
        autoComplete="new-password"
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        error={errors.confirm}
      />
      <Button type="submit" loading={submitting}>
        Change password
      </Button>
    </form>
  )
}
