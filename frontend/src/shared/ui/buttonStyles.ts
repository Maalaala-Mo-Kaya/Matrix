export type ButtonVariant = 'primary' | 'ghost'

/** Shared look for buttons and for links styled as buttons. */
export const BUTTON_BASE =
  'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition disabled:cursor-not-allowed disabled:opacity-60'

export const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'h-12 px-4 bg-accent-solid text-accent-fg hover:brightness-110',
  ghost: 'h-10 px-3 border border-line bg-surface text-fg hover:bg-line/40',
}

export function buttonClassName(variant: ButtonVariant = 'primary', fullWidth = false): string {
  return `${BUTTON_BASE} ${BUTTON_VARIANTS[variant]} ${fullWidth ? 'w-full' : ''}`
}
