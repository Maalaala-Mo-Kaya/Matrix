import { Link, NavLink } from 'react-router'
import { TermStatusBadge, useWorkspaceTerm } from '@/entities/term'
import { LogoutButton } from '@/features/logout'
import { CalendarIcon, Logo, XIcon } from '@/shared/ui'
import { NAV_ITEMS } from '../config/nav'

interface SidebarProps {
  /** Mobile drawer state; ignored at lg and up, where the sidebar is always shown. */
  open: boolean
  onClose: () => void
}

/** Left navigation: brand, the Hub's sections, the workspace term card and Log out. */
export function Sidebar({ open, onClose }: SidebarProps) {
  const { workspace } = useWorkspaceTerm()

  return (
    <>
      {/* Mobile backdrop */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 z-30 bg-[rgb(10_16_32/0.45)] transition-opacity lg:hidden ${
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />
      <aside
        id="app-sidebar"
        aria-label="Main navigation"
        className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-line bg-surface transition-transform duration-200 lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:w-64 lg:translate-x-0 ${
          open ? 'translate-x-0 shadow-xl' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 pt-6 pb-8">
          <Link to="/" onClick={onClose} className="rounded-lg">
            <Logo caption="ACLC College of Mandaue" />
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-fg lg:hidden"
          >
            <XIcon />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3">
          <p className="px-3 pb-2 text-[11px] font-semibold tracking-wider text-muted uppercase">Menu</p>
          <ul className="space-y-1">
            {NAV_ITEMS.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.to === '/'}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition ${
                      isActive
                        ? 'bg-accent-solid text-accent-fg shadow-[0_6px_16px_-6px_var(--accent-solid)]'
                        : 'text-muted hover:bg-surface-2 hover:text-fg'
                    }`
                  }
                >
                  {item.icon}
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="space-y-3 p-3">
          {workspace && (
            <div className="rounded-2xl bg-accent-soft p-4">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-accent uppercase">
                <CalendarIcon width={14} height={14} /> Workspace term
              </p>
              <p className="mt-2 text-sm font-semibold text-fg">AY {workspace.academicYear}</p>
              <p className="text-sm text-muted">{workspace.semesterName}</p>
              <div className="mt-3">
                <TermStatusBadge term={workspace} />
              </div>
            </div>
          )}
          <LogoutButton appearance="nav" />
        </div>
      </aside>
    </>
  )
}
