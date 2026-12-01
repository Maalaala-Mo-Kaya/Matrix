import { defaultConfig } from '@tamagui/config/v5'
import { createFont, createTamagui } from 'tamagui'

// Font sizes and line heights shared by both families (px).
const SIZES = { 1: 12, 2: 13, 3: 14, 4: 15, 5: 18, 6: 20, 7: 28, 8: 32 } as const
const LINE = { 1: 16, 2: 18, 3: 20, 4: 24, 5: 26, 6: 28, 7: 32, 8: 38 } as const

// Same stacks as --font-sans / --font-display in app/styles/index.css.
const SYSTEM_FALLBACK = "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"

const bodyFont = createFont({
  family: `'Funnel Sans Variable', ${SYSTEM_FALLBACK}`,
  size: SIZES,
  lineHeight: LINE,
  weight: { 4: '400', 6: '600' },
  letterSpacing: { 4: 0 },
})
const headingFont = createFont({
  family: `'Funnel Display Variable', ${SYSTEM_FALLBACK}`,
  size: SIZES,
  lineHeight: LINE,
  weight: { 4: '500', 6: '700' },
  letterSpacing: { 4: 0 },
})

// The single theme. Values point at the app's CSS variables (index.css), which
// stay the source of truth. Theme keys must never share a name with one of
// those variables: Tamagui emits each key as `--<key>: <value>`, so a key named
// `accent` would become `--accent: var(--accent)`, a self-cycle.
const light = {
  background: 'var(--surface)',
  backgroundHover: 'var(--surface-2)',
  backgroundPress: 'var(--surface-2)',
  backgroundFocus: 'var(--surface)',
  color: 'var(--fg)',
  colorHover: 'var(--fg)',
  colorPress: 'var(--fg)',
  colorFocus: 'var(--fg)',
  borderColor: 'var(--line)',
  borderColorHover: 'var(--line)',
  borderColorPress: 'var(--line)',
  borderColorFocus: 'var(--focus)',
  placeholderColor: 'var(--muted)',
  brand: 'var(--accent)',
  brandRed: 'var(--brand-red)',
  dangerColor: 'var(--danger)',
  // Tamagui 3's own components (Button, Checkbox, Input, Accordion) style
  // themselves with kebab-case theme names in their string-form styles, for
  // example "background hover:background-hover" and "focus-visible:outline-color".
  // Without these keys those lookups fail (dev warning "unknown color …") and
  // the hover/press/focus colours fall back. None of these clash with the
  // app's own variables (which are --color-*, --surface, --line, ...).
  'background-hover': 'var(--surface-2)',
  'background-press': 'var(--surface-2)',
  'background-focus': 'var(--surface)',
  'color-press': 'var(--fg)',
  'border-color': 'var(--line)',
  'border-color-hover': 'var(--line)',
  'border-color-press': 'var(--line)',
  'border-color-focus': 'var(--focus)',
  'outline-color': 'var(--focus)',
  'shadow-color': 'rgba(11, 26, 63, 0.16)',
}

const baseTokens = defaultConfig.tokens

export const config = createTamagui({
  ...defaultConfig,
  settings: {
    ...defaultConfig.settings,
    // Light only. Without this Tamagui emits `@media (prefers-color-scheme)`
    // blocks, including a global `body{background;color}` rule that would
    // override the app's own body colours.
    shouldAddPrefersColorThemes: false,
  },
  tokens: {
    ...baseTokens,
    // 8 px controls (lg), 12 px surfaces (xl); matches --radius-control / --radius-surface.
    radius: { ...baseTokens.radius, lg: 8, xl: 12, '2xl': 16 },
    // Stacking order, matching the app: menu drawer (z-40) < dialog < toast (z-60).
    // 1 and 10 are used inside Tamagui's own components; as tokens they no longer warn.
    zIndex: { 0: 0, 1: 1, 10: 10, drawer: 40, dialog: 50, toast: 60 },
  },
  fonts: { body: bodyFont, heading: headingFont },
  themes: { light },
  // Mirrors Tailwind's sm / md / lg / xl breakpoints (min-width).
  media: {
    sm: { minWidth: 640 },
    md: { minWidth: 768 },
    lg: { minWidth: 1024 },
    xl: { minWidth: 1280 },
  },
})

export type AppConfig = typeof config

declare module 'tamagui' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface TamaguiCustomConfig extends AppConfig {}
}

export default config
