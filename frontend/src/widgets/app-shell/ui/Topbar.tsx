import { useLocation } from 'react-router'
import { TermSelector } from '@/features/select-workspace-term'
import { ThemeSwitcher } from '@/features/switch-theme'
import { MenuIcon } from '@/shared/ui'
import { findNavItem } from '../config/nav'

/** Page title on the left; the global term bar, theme and account on the right. */
export function Topbar({ onOpenMenu, menuOpen }: { onOpenMenu: () => void; menuOpen: boolean }) {
  const { pathname } = useLocation()
  const page = findNavItem(pathname)

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-bg/85 backdrop-blur">
      <div className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Open menu"
          aria-expanded={menuOpen}
          aria-controls="app-sidebar"
          className="-ml-1 rounded-lg p-2 text-muted hover:bg-surface hover:text-fg lg:hidden"
        >
          <MenuIcon />
        </button>

        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold text-fg sm:text-xl">{page.label}</h1>
          <p className="hidden truncate text-sm text-muted sm:block">{page.description}</p>
        </div>

        <div className="hidden items-center gap-3 sm:flex">
          <TermSelector />
          <ThemeSwitcher compact />
          <div className="hidden items-center gap-2.5 border-l border-line pl-3 md:flex">
            <span
              aria-hidden="true"
              className="grid h-9 w-9 place-items-center rounded-full bg-accent-solid text-sm font-semibold text-accent-fg"
            >
              A
            </span>
            <span className="text-sm leading-tight">
              <span className="block font-semibold text-fg">Administrator</span>
              <span className="block text-xs text-muted">Scheduling office</span>
            </span>
          </div>
        </div>
      </div>
      {/* On phones the term bar and theme switcher get their own row, so the title keeps its space. */}
      <div className="flex items-center justify-between gap-2 px-4 pb-3 sm:hidden">
        <TermSelector />
        <ThemeSwitcher compact />
      </div>
    </header>
  )
}
