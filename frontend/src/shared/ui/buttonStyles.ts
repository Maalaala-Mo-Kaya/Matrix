/** 'ghost' is the old name of 'secondary' and keeps working. 'danger-solid' is for confirm dialogs only. */
export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'danger-solid' | 'quiet' | 'ghost'

/**
 * Shared look for links styled as buttons. Documented exception: this stays
 * Tailwind because router <Link>s cannot be a Tamagui Button. Keep colours,
 * radius and heights in step with Button.tsx.
 */
export const BUTTON_BASE =
  'inline-flex items-center justify-center gap-2 rounded-lg text-base font-semibold whitespace-nowrap transition-colors duration-200 ease-out disabled:cursor-not-allowed disabled:opacity-60'

const SECONDARY = 'h-10 px-4 border border-line-strong bg-surface text-fg shadow-[var(--shadow-button)] hover:bg-surface-2'

export const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'h-10 px-4 bg-accent text-accent-fg hover:brightness-110',
  secondary: SECONDARY,
  ghost: SECONDARY,
  danger: 'h-10 px-4 border border-danger bg-surface text-danger shadow-[var(--shadow-button)] hover:bg-danger-soft',
  'danger-solid': 'h-10 px-4 bg-danger text-white hover:brightness-110',
  quiet: 'h-10 px-2.5 text-accent hover:bg-surface-2',
}

export function buttonClassName(variant: ButtonVariant = 'primary', fullWidth = false, size: 'md' | 'lg' = 'md'): string {
  const tall = size === 'lg' ? 'h-12!' : ''
  return `${BUTTON_BASE} ${BUTTON_VARIANTS[variant]} ${tall} ${fullWidth ? 'w-full' : ''}`
}
