import type { ButtonHTMLAttributes, MouseEventHandler } from 'react'
import { Button as TamaguiButton, styled } from 'tamagui'
import type { ButtonVariant } from './buttonStyles'
import { Spinner } from './Spinner'

export type ButtonSize = 'md' | 'lg'

interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'style' | 'onClick'> {
  variant?: ButtonVariant
  loading?: boolean
  fullWidth?: boolean
  /** Height: md = 40px, lg = 48px. Defaults to lg for primary and md for ghost. */
  size?: ButtonSize
  onClick?: MouseEventHandler<HTMLButtonElement>
}

// Colours mirror buttonStyles.ts (bg-accent-solid / text-accent-fg; border-line bg-surface text-fg).
// The app CSS variables are used directly where the theme has no matching key.
const Frame = styled(TamaguiButton, {
  rounded: 'lg',
  fontWeight: '500',
  fontSize: 14,
  gap: 8,
  cursor: 'pointer',
  variants: {
    look: {
      primary: {
        bg: 'var(--accent-solid)',
        opacity: 'hover:0.9 press:0.8',
        color: 'var(--accent-fg)',
        borderWidth: 0,
        px: 16,
      },
      ghost: {
        bg: 'background hover:var(--surface-2) press:var(--surface-2)',
        color: 'color',
        borderWidth: 1,
        borderColor: 'borderColor',
        px: 12,
      },
    },
    tall: {
      md: { height: 40 },
      lg: { height: 48 },
    },
    block: {
      true: { width: '100%' },
    },
    off: {
      true: { opacity: 0.6, cursor: 'not-allowed' },
    },
  } as const,
})

export function Button({
  variant = 'primary',
  size,
  loading = false,
  fullWidth = false,
  disabled,
  type = 'button',
  children,
  onClick,
  ...rest
}: ButtonProps) {
  const isDisabled = Boolean(disabled || loading)
  return (
    // Tamagui renders a real <button> (default render), so type and form reach the DOM.
    <Frame
      {...(rest as object)}
      look={variant}
      tall={size ?? (variant === 'primary' ? 'lg' : 'md')}
      block={fullWidth}
      off={isDisabled}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      onPress={isDisabled ? undefined : (onClick as never)}
    >
      {loading && <Spinner />}
      {children}
    </Frame>
  )
}
