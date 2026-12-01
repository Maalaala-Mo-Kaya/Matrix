import { useState } from 'react'
import { Link } from 'react-router'
import { NewPasswordStep, QuestionsStep } from '@/features/password-recovery'
import { buttonClassName } from '@/shared/ui'
import { AuthLayout } from '@/widgets/auth-layout'

type Step = { name: 'questions' } | { name: 'password'; resetToken: string } | { name: 'done' }

const STEPS = {
  questions: { number: 1, title: 'Answer your security questions' },
  password: { number: 2, title: 'Set a new password' },
  done: { number: 3, title: 'Password reset' },
} as const

const backLink = (
  <Link to="/login" className="font-medium text-accent hover:underline">
    Back to sign in
  </Link>
)

/** Three-step recovery wizard: questions, new password, done. */
export function ForgotPasswordPage() {
  const [step, setStep] = useState<Step>({ name: 'questions' })
  const { number, title } = STEPS[step.name]

  return (
    <AuthLayout
      title={title}
      eyebrow={`Step ${number} of 3`}
      // On the last step the primary button is the way back, so the extra link is not repeated.
      footer={step.name === 'done' ? undefined : backLink}
    >
      {step.name === 'questions' && (
        <QuestionsStep onVerified={(resetToken) => setStep({ name: 'password', resetToken })} />
      )}
      {step.name === 'password' && (
        <NewPasswordStep resetToken={step.resetToken} onDone={() => setStep({ name: 'done' })} />
      )}
      {step.name === 'done' && (
        <div className="space-y-8">
          <p role="status" className="text-center text-fg">
            Password reset. You can now sign in with your new password.
          </p>
          <Link to="/login" className={buttonClassName('primary', true, 'lg')}>
            Back to sign in
          </Link>
        </div>
      )}
    </AuthLayout>
  )
}
