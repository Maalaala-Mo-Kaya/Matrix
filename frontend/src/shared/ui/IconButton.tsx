import type { ReactNode, Ref } from 'react'
import { Button as TamaguiButton, styled } from 'tamagui'

interface IconButtonProps {
  /** Accessible name (aria-label). */
  label: string
  icon: ReactNode
  onClick?: () => void
  disabled?: boolean
  /** Visual diameter: sm = 32px, md = 40px. The touch hit area is always 44px. */
  size?: 'sm' | 'md'
  type?: 'button' | 'submit' | 'reset'
  'aria-expanded'?: boolean
  'aria-controls'?: string
  ref?: Ref<HTMLButtonElement>
}

// Hit-area approach: the button's outer box is always 44x44. A transparent border fills the gap
// between the visual circle and 44px, and background-clip: padding-box keeps the hover fill to the
// circle only (the border area is clickable but unpainted). A negative margin of the same width gives
// the layout footprint back, so the button takes only its visual size (32/40) in the flow.
// The focus ring comes from the global :focus-visible rule and is not suppressed.
const Frame = styled(TamaguiButton, {
  p: 0,
  rounded: 'lg',
  cursor: 'pointer',
  borderColor: 'transparent',
  bg: 'transparent hover:var(--surface-2) press:var(--surface-2)',
  color: 'var(--muted)',
  items: 'center',
  justify: 'center',
  variants: {
    dim: {
      sm: { width: 44, height: 44, borderWidth: 6, m: -6 },
      md: { width: 44, height: 44, borderWidth: 2, m: -2 },
    },
    off: {
      true: { opacity: 0.5, cursor: 'not-allowed' },
    },
  } as const,
})

export function IconButton({ label, icon, onClick, disabled, size = 'md', type = 'button', ...rest }: IconButtonProps) {
  return (
    <Frame
      {...(rest as object)}
      dim={size}
      off={Boolean(disabled)}
      type={type}
      disabled={disabled}
      aria-label={label}
      style={{ backgroundClip: 'padding-box' }}
      onPress={disabled ? undefined : (onClick as never)}
    >
      {icon}
    </Frame>
  )
}
