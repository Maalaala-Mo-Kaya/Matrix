import { useEffect, useState, type FormEvent } from 'react'
import { api, type RecoveryQuestion } from '@/shared/api'
import { Button, Spinner, TextField } from '@/shared/ui'
import { RecoveryLocked } from './RecoveryLocked'

const UNEXPECTED = 'Something went wrong. Try again.'

type Answers = Record<string, string>

function incorrectMessage(attemptsLeft: number) {
  return `One or more answers are incorrect. ${attemptsLeft} ${attemptsLeft === 1 ? 'attempt' : 'attempts'} left.`
}

/** Step 1: answer the security questions. Shows the locked state while recovery is locked. */
export function QuestionsStep({ onVerified }: { onVerified: (resetToken: string) => void }) {
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [questions, setQuestions] = useState<RecoveryQuestion[]>([])
  const [lockedUntil, setLockedUntil] = useState<string | null>(null)
  const [answers, setAnswers] = useState<Answers>({})
  const [fieldErrors, setFieldErrors] = useState<Answers>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let cancelled = false
    api
      .getRecoveryQuestions()
      .then((result) => {
        if (cancelled) return
        setQuestions(result.questions)
        setLockedUntil(result.lockedUntil)
      })
      .catch(() => {
        if (!cancelled) setLoadError('Could not load the security questions. Try again later.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const missing: Answers = {}
    for (const question of questions) {
      if (!answers[question.id]?.trim()) missing[question.id] = 'Enter an answer.'
    }
    setFieldErrors(missing)
    if (Object.keys(missing).length > 0) return

    setSubmitting(true)
    setFormError(null)
    try {
      const result = await api.verifyRecoveryAnswers(
        questions.map((question) => ({ id: question.id, answer: answers[question.id] })),
      )
      if (result.ok) return onVerified(result.resetToken)
      setAnswers({})
      if (result.lockedUntil) setLockedUntil(result.lockedUntil)
      else setFormError(incorrectMessage(result.attemptsLeft))
    } catch {
      setFormError(UNEXPECTED)
    }
    setSubmitting(false)
  }

  if (loading) {
    return (
      <div role="status" className="flex justify-center py-8 text-muted">
        <Spinner className="h-7 w-7" />
        <span className="sr-only">Loading questions</span>
      </div>
    )
  }

  if (loadError) {
    return (
      <p role="alert" className="text-center text-danger">
        {loadError}
      </p>
    )
  }

  if (lockedUntil) {
    return <RecoveryLocked lockedUntil={lockedUntil} onExpire={() => setLockedUntil(null)} />
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {formError && (
        <p role="alert" className="text-sm text-danger">
          {formError}
        </p>
      )}
      {questions.map((question, index) => (
        <TextField
          key={question.id}
          label={question.text}
          autoComplete="off"
          autoFocus={index === 0}
          required
          value={answers[question.id] ?? ''}
          onChange={(event) => setAnswers((prev) => ({ ...prev, [question.id]: event.target.value }))}
          error={fieldErrors[question.id]}
        />
      ))}
      <Button type="submit" size="lg" fullWidth loading={submitting}>
        Continue
      </Button>
    </form>
  )
}
