import type { ReactNode } from 'react'
import { THEME_LABELS, useTheme } from '@/entities/theme'
import { api, type ThemePreference } from '@/shared/api'
import { MonitorIcon, MoonIcon, SunIcon } from '@/shared/ui'

const OPTIONS: { value: ThemePreference; icon: ReactNode }[] = [
  { value: 'light', icon: <SunIcon width={16} height={16} /> },
  { value: 'dark', icon: <MoonIcon width={16} height={16} /> },
  { value: 'system', icon: <MonitorIcon width={16} height={16} /> },
]

/**
 * Segmented Day / Night / System control. Saves through the API (which needs a
 * session) and localStorage. Render it only inside the authenticated layout.
 */
export function ThemeSwitcher({ compact = false }: { compact?: boolean }) {
  const { preference, setPreference } = useTheme()

  async function choose(theme: ThemePreference) {
    if (theme === preference) return
    const previous = preference
    setPreference(theme)
    try {
      await api.setThemePreference(theme)
    } catch {
      setPreference(previous)
    }
  }

  return (
    <div role="group" aria-label="Theme" className="inline-flex rounded-xl border border-line bg-surface p-1 shadow-card">
      {OPTIONS.map(({ value, icon }) => {
        const active = preference === value
        return (
          <button
            key={value}
            type="button"
            aria-pressed={active}
            title={THEME_LABELS[value]}
            onClick={() => choose(value)}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium transition ${
              active ? 'bg-accent-solid text-accent-fg' : 'text-muted hover:text-fg'
            }`}
          >
            {icon}
            <span className={compact ? 'sr-only' : 'max-sm:sr-only'}>{THEME_LABELS[value]}</span>
          </button>
        )
      })}
    </div>
  )
}
