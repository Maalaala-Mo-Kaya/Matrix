import type { ThemePreference } from '@/shared/api'

export type ResolvedTheme = 'light' | 'dark'

/** Keep in sync with the pre-paint script in index.html. */
export const THEME_STORAGE_KEY = 'matrix.theme'
export const DARK_QUERY = '(prefers-color-scheme: dark)'

export const THEME_LABELS: Record<ThemePreference, string> = {
  light: 'Day',
  dark: 'Night',
  system: 'System',
}

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark'
}

export function readStoredTheme(): ThemePreference {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY)
    return isThemePreference(stored) ? stored : 'system'
  } catch {
    return 'system'
  }
}

export function storeTheme(theme: ThemePreference): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme)
  } catch {
    // Storage unavailable: the preference lasts for this page only.
  }
}

export function resolveTheme(preference: ThemePreference, systemPrefersDark: boolean): ResolvedTheme {
  if (preference === 'system') return systemPrefersDark ? 'dark' : 'light'
  return preference
}

export function applyTheme(resolved: ResolvedTheme): void {
  const root = document.documentElement
  root.dataset.theme = resolved
  root.style.colorScheme = resolved
}
