import { LogoutButton } from '@/features/logout'
import { ThemeSwitcher } from '@/features/switch-theme'
import { Logo } from '@/shared/ui'

/** Top bar of the authenticated area: brand, theme switcher and Log out. */
export function AppHeader() {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3">
        <Logo />
        <div className="flex items-center gap-3">
          <ThemeSwitcher />
          <LogoutButton />
        </div>
      </div>
    </header>
  )
}
