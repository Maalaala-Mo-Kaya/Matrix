import { useRef, useState, type FormEvent } from 'react'
import { useSession } from '@/entities/session'
import { api } from '@/shared/api'
import { Button, PasswordInput } from '@/shared/ui'

const ERRORS = {
  empty: 'Enter your password.',
  incorrect: 'Incorrect password.', // E1.1
  unexpected: 'Something went wrong. Try again.',
} as const

/** Administrator password form. Calls onSuccess once the session is established. */
export function LoginForm({ onSuccess }: { onSuccess: () => void }) {
  const { refresh } = useSession()
  const inputRef = useRef<HTMLInputElement>(null)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  function fail(message: string) {
    setError(message)
    setPassword('')
    setSubmitting(false)
    inputRef.current?.focus()
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!password) {
      setError(ERRORS.empty)
      inputRef.current?.focus()
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const result = await api.login(password)
      if (!result.ok) return fail(result.code === 'THROTTLED' ? result.message : ERRORS.incorrect)
      await refresh()
      onSuccess()
    } catch {
      fail(ERRORS.unexpected)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      <PasswordInput
        ref={inputRef}
        label="Password"
        autoComplete="current-password"
        autoFocus
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={error}
      />
      <Button type="submit" size="lg" fullWidth loading={submitting}>
        Sign in
      </Button>
    </form>
  )
}
