import { useEffect, useState } from 'react'
import { Link, NavLink } from 'react-router'
import { useSession } from '@/entities/session'
import { LogoutButton } from '@/features/logout'
import { TermSelector } from '@/features/select-workspace-term'
import { Drawer, IconButton, Logo, MenuIcon, SlidersIcon, XIcon } from '@/shared/ui'
import { NAV_ITEMS } from '../config/nav'
import { AccountMenu } from './AccountMenu'

/** The nav items the signed-in role may use. */
function useNavItems() {
  const { can } = useSession()
  return NAV_ITEMS.filter((item) => !item.permission || can(item.permission))
}

const DESKTOP_QUERY = '(min-width: 1024px)'

/** Content of the mobile drawer: vertical links, the term selector and Log out. */
function DrawerContent({ onClose }: { onClose: () => void }) {
  const items = useNavItems()
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-4 pt-4 pb-4">
        <Link to="/" onClick={onClose} className="flex min-h-11 items-center rounded-lg">
          <Logo />
        </Link>
        <IconButton label="Close menu" icon={<XIcon />} onClick={onClose} />
      </div>
      <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3">
        <ul className="space-y-1">
          {items.map((item) => (
            <li key={item.to}>
              <NavLink
                to={item.to}
                end={item.to === '/'}
                onClick={onClose}
                className={({ isActive }) =>
                  `flex h-11 items-center rounded-lg px-3 text-base font-semibold transition-colors duration-200 ease-out ${
                    isActive ? 'bg-accent-soft text-accent' : 'text-fg hover:bg-surface-2'
                  }`
                }
              >
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className="space-y-3 border-t border-line p-3">
        <TermSelector dropUp />
        <NavLink
          to="/settings"
          onClick={onClose}
          className="flex h-11 items-center gap-3 rounded-lg px-3 text-base font-semibold text-fg hover:bg-surface-2"
        >
          <SlidersIcon width={18} height={18} /> Settings
        </NavLink>
        <LogoutButton appearance="nav" />
      </div>
    </div>
  )
}

/** Ink masthead: brand and nav on one line from lg up; a menu button and Drawer below it. */
export function Masthead() {
  const items = useNavItems()
  const [menuOpen, setMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 0)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Widening to lg closes the drawer, since the nav row takes over.
  useEffect(() => {
    const query = window.matchMedia(DESKTOP_QUERY)
    const onChange = (event: MediaQueryListEvent) => event.matches && setMenuOpen(false)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  const close = () => setMenuOpen(false)

  return (
    <header
      className={`sticky top-0 z-20 border-b bg-ink text-white transition-colors duration-200 ease-out ${
        scrolled ? 'border-ink-2' : 'border-transparent'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-6 px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex min-h-11 shrink-0 items-center gap-2.5 rounded-lg">
          <Logo tone="ink" />
        </Link>

        <nav aria-label="Main navigation" className="hidden h-full flex-1 lg:block">
          <ul className="flex h-full items-stretch gap-1">
            {items.map((item) => (
              <li key={item.to} className="flex">
                <NavLink
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `relative flex items-center px-3 text-base font-medium whitespace-nowrap transition-colors duration-200 ease-out hover:text-white ${
                      isActive
                        ? 'text-white after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:bg-accent-on-ink'
                        : 'text-white/75'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto hidden items-center gap-3 lg:flex">
          <TermSelector tone="ink" />
          <Link
            to="/settings"
            aria-label="Settings"
            title="Settings"
            className="grid h-11 w-11 place-items-center rounded-full text-white/80 transition-colors duration-200 ease-out hover:bg-white/15 hover:text-white"
          >
            <SlidersIcon width={20} height={20} />
          </Link>
          <AccountMenu />
        </div>

        <div className="ml-auto text-white lg:hidden">
          <IconButton
            label="Open menu"
            icon={<MenuIcon />}
            onClick={() => setMenuOpen(true)}
            aria-expanded={menuOpen}
          />
        </div>
      </div>

      <Drawer open={menuOpen} onClose={close} label="Navigation">
        <DrawerContent onClose={close} />
      </Drawer>
    </header>
  )
}
