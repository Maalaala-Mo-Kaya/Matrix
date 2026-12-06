import type { ButtonHTMLAttributes, MouseEventHandler } from 'react'
import { Button as TamaguiButton, styled } from 'tamagui'
import type { ButtonVariant } from './buttonStyles'
import { Spinner } from './Spinner'

export type ButtonSize = 'md' | 'lg'

interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'style' | 'onClick'> {
  variant?: ButtonVariant
  loading?: boolean
  fullWidth?: boolean
  /** Height: md = 44px (default, the touch-target minimum), lg = 48px. */
  size?: ButtonSize
  onClick?: MouseEventHandler<HTMLButtonElement>
}

// Colours mirror buttonStyles.ts.
// The app CSS variables are used directly where the theme has no matching key.
const Frame = styled(TamaguiButton, {
  rounded: 'lg',
  fontWeight: '600',
  fontSize: 15,
  gap: 8,
  cursor: 'pointer',
  variants: {
    look: {
      primary: {
        bg: 'var(--accent)',
        opacity: 'hover:0.9 press:0.8',
        color: 'var(--accent-fg)',
        borderWidth: 0,
        px: 16,
      },
      secondary: {
        bg: 'background hover:var(--surface-2) press:var(--surface-2)',
        color: 'color',
        borderWidth: 1,
        borderColor: 'var(--line-strong)',
        boxShadow: 'var(--shadow-button)',
        px: 16,
      },
      danger: {
        bg: 'background hover:var(--danger-soft) press:var(--danger-soft)',
        color: 'var(--danger)',
        borderWidth: 1,
        borderColor: 'var(--danger)',
        boxShadow: 'var(--shadow-button)',
        px: 16,
      },
      // Solid danger: confirm dialogs only.
      'danger-solid': {
        bg: 'var(--danger)',
        opacity: 'hover:0.9 press:0.8',
        color: '#fff',
        borderWidth: 0,
        px: 16,
      },
      quiet: {
        bg: 'transparent hover:var(--surface-2) press:var(--surface-2)',
        color: 'var(--accent)',
        borderWidth: 0,
        px: 10,
      },
    },
    tall: {
      md: { height: 44 },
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
  const look = variant === 'ghost' ? 'secondary' : variant
  const fgColor =
    look === 'primary' || look === 'danger-solid'
      ? 'var(--accent-fg)'
      : look === 'danger'
        ? 'var(--danger)'
        : look === 'quiet'
          ? 'var(--accent)'
          : 'var(--fg)'
  return (
    // Tamagui renders a real <button> (default render), so type and form reach the DOM.
    <Frame
      {...(rest as object)}
      look={look}
      tall={size ?? 'md'}
      block={fullWidth}
      off={isDisabled}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      style={{ color: fgColor }}
      onPress={isDisabled ? undefined : (onClick as never)}
    >
      {loading && <Spinner />}
      {children}
    </Frame>
  )
}
