export type ButtonVariant = 'primary' | 'ghost'

/**
 * Shared look for links styled as buttons. Documented exception: this stays
 * Tailwind because router <Link>s cannot be a Tamagui Button. Keep colours,
 * radius and heights in step with Button.tsx.
 */
export const BUTTON_BASE =
  'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition disabled:cursor-not-allowed disabled:opacity-60'

export const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'h-12 px-4 bg-accent-solid text-accent-fg hover:brightness-110',
  ghost: 'h-10 px-3 border border-line bg-surface text-fg hover:bg-line/40',
}

export function buttonClassName(variant: ButtonVariant = 'primary', fullWidth = false): string {
  return `${BUTTON_BASE} ${BUTTON_VARIANTS[variant]} ${fullWidth ? 'w-full' : ''}`
}
