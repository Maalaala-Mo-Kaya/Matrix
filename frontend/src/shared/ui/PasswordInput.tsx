import { useState } from 'react'
import { EyeIcon, EyeOffIcon } from './icons'
import { TextField, type TextFieldProps } from './TextField'

type PasswordInputProps = Omit<TextFieldProps, 'type' | 'endAdornment'>

/** TextField with an eye toggle that shows or hides the value. */
export function PasswordInput(props: PasswordInputProps) {
  const [visible, setVisible] = useState(false)

  return (
    <TextField
      {...props}
      type={visible ? 'text' : 'password'}
      endAdornment={
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          className="relative flex h-9 w-9 items-center after:absolute after:-inset-1 after:content-[''] justify-center rounded-md text-muted transition-colors duration-200 hover:text-fg"
        >
          {visible ? <EyeOffIcon /> : <EyeIcon />}
        </button>
      }
    />
  )
}
