import type { ReactNode } from 'react'
import { Logo } from '@/shared/ui'
import { TimetableBoard } from './TimetableBoard'

interface AuthLayoutProps {
  title: string
  subtitle?: string
  /** Small text line under the title, such as "Step 1 of 3". */
  eyebrow?: string
  children: ReactNode
  /** Centered line under the form, such as a secondary link. */
  footer?: ReactNode
}

/** Full-bleed ink page with the timetable board behind a centred wordmark and white surface; shared by Login and Forgot Password. */
export function AuthLayout({ title, subtitle, eyebrow, children, footer }: AuthLayoutProps) {
  return (
    <div className="relative min-h-dvh overflow-hidden bg-ink text-white">
      <TimetableBoard />
      <main className="relative mx-auto flex min-h-dvh w-full max-w-[56rem] flex-col items-center justify-center px-5 py-10 text-center">
        <Logo size="lg" markOnly />
        <p
          aria-hidden="true"
          className="mt-5 font-display font-bold text-white"
          style={{ fontSize: 'clamp(3.5rem, 8vw, 6.5rem)', lineHeight: 0.95, letterSpacing: '-0.04em' }}
        >
          Sched Matrix
        </p>
        <p className="mt-4 text-lg text-white/80">Class scheduling for ACLC College of Mandaue.</p>

        <div className="mt-8 w-full max-w-[400px] rounded-xl bg-surface p-6 text-left text-fg sm:p-8">
          <header>
            <h1 className="text-lg font-bold leading-tight">{title}</h1>
            {eyebrow && <p className="mt-1.5 text-sm text-muted">{eyebrow}</p>}
            {subtitle && <p className="mt-1.5 text-base text-muted">{subtitle}</p>}
          </header>
          <div className="mt-6">{children}</div>
          {footer && <div className="mt-6 text-center text-sm text-muted">{footer}</div>}
        </div>
      </main>
    </div>
  )
}
