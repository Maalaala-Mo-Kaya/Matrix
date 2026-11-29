import { act, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { installMatchMedia } from '@/shared/lib/test'
import { resolveTheme, THEME_STORAGE_KEY } from './theme'
import { useTheme } from './ThemeContext'
import { ThemeProvider } from './ThemeProvider'

function Probe() {
  const { preference, resolved } = useTheme()
  return <p>{`${preference}:${resolved}`}</p>
}

const html = () => document.documentElement

describe('resolveTheme', () => {
  it('maps system to the OS preference and keeps explicit choices', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
  })
})

describe('ThemeProvider', () => {
  it('defaults to system and follows the OS', () => {
    installMatchMedia(true)
    render(<ThemeProvider><Probe /></ThemeProvider>)
    expect(screen.getByText('system:dark')).toBeInTheDocument()
    expect(html().dataset.theme).toBe('dark')
    expect(html().style.colorScheme).toBe('dark')
  })

  it.each([
    ['light', 'light'],
    ['dark', 'dark'],
  ])('applies a stored %s preference regardless of the OS', (stored, expected) => {
    installMatchMedia(stored === 'light')
    localStorage.setItem(THEME_STORAGE_KEY, stored)
    render(<ThemeProvider><Probe /></ThemeProvider>)
    expect(html().dataset.theme).toBe(expected)
  })

  it('falls back to system when the stored value is invalid', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'purple')
    render(<ThemeProvider><Probe /></ThemeProvider>)
    expect(screen.getByText('system:light')).toBeInTheDocument()
  })

  it('updates live when the OS theme changes while on system', () => {
    const media = installMatchMedia(false)
    render(<ThemeProvider><Probe /></ThemeProvider>)
    expect(html().dataset.theme).toBe('light')

    act(() => media.setDark(true))
    expect(screen.getByText('system:dark')).toBeInTheDocument()
    expect(html().dataset.theme).toBe('dark')

    act(() => media.setDark(false))
    expect(html().dataset.theme).toBe('light')
  })

  it('ignores OS changes when an explicit theme is chosen', () => {
    const media = installMatchMedia(false)
    localStorage.setItem(THEME_STORAGE_KEY, 'light')
    render(<ThemeProvider><Probe /></ThemeProvider>)
    act(() => media.setDark(true))
    expect(html().dataset.theme).toBe('light')
  })
})
