/** Shared Tamagui props for every dialog. Line heights are pixel strings: a bare number on a Tamagui text prop is a multiple of the font size (22 on 15px text gave 330px lines). */

const WIDTH_REM = { sm: 28, md: 36, lg: 52, xl: 72 }
export type DialogSize = keyof typeof WIDTH_REM

/** Props for Dialog.Content / AlertDialog.Content: width follows the screen, height never passes the viewport. */
export function dialogContentProps(size: DialogSize) {
  return {
    bg: 'background',
    color: 'color',
    borderWidth: 1,
    borderColor: 'borderColor',
    rounded: 12,
    p: 0,
    width: `min(${WIDTH_REM[size]}rem, calc(100vw - 2rem))`,
    maxH: 'calc(100dvh - 2rem)',
    overflow: 'hidden',
    flexDirection: 'column',
    boxShadow: '0 8px 28px rgba(11, 26, 63, 0.16)',
  } as const
}

export const dialogTitleProps = {
  m: 0,
  fontSize: 18,
  fontWeight: '700',
  color: 'color',
  style: { fontFamily: 'var(--font-display)', lineHeight: '24px' },
} as const

export const dialogDescriptionProps = {
  m: 0,
  mt: 2,
  fontSize: 15,
  color: 'var(--muted)',
  style: { lineHeight: '22px' },
} as const

