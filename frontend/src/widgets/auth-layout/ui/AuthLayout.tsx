import type { ReactNode } from 'react'
import { Logo } from '@/shared/ui'

interface AuthLayoutProps {
  title: string
  subtitle?: string
  /** Small line under the title, such as "Step 1 of 3". */
  eyebrow?: string
  children: ReactNode
  /** Centered line under the form, such as a secondary link. */
  footer?: ReactNode
}

/** One centered column on the plain page background, shared by Login and Forgot Password. */
export function AuthLayout({ title, subtitle, eyebrow, children, footer }: AuthLayoutProps) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[440px] flex-col px-5 pb-12 pt-12 sm:pt-20">
      <div className="flex justify-center">
        <Logo size="lg" />
      </div>
      <header className="mt-12 text-center">
        <h1 className="text-[22px] font-semibold leading-tight text-fg">{title}</h1>
        {eyebrow && <p className="mt-2 text-sm text-muted">{eyebrow}</p>}
        {subtitle && <p className="mt-2 text-base text-muted">{subtitle}</p>}
      </header>
      <div className="mt-10">{children}</div>
      {footer && <div className="mt-6 text-center text-sm text-muted">{footer}</div>}
    </main>
  )
}
