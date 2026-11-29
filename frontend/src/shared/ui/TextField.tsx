import { useId, type InputHTMLAttributes, type ReactNode, type Ref } from 'react'

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string
  error?: string | null
  hint?: ReactNode
  endAdornment?: ReactNode
  ref?: Ref<HTMLInputElement>
}

/** Label above a 48px input. Error and hint are linked to the input through aria-describedby. */
export function TextField({ label, error, hint, endAdornment, className = '', ref, ...rest }: TextFieldProps) {
  const id = useId()
  const errorId = `${id}-error`
  const hintId = `${id}-hint`
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined

  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-semibold text-fg">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          ref={ref}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`h-12 w-full rounded-lg border bg-surface px-4 text-base text-fg placeholder:text-muted ${
            endAdornment ? 'pr-12' : ''
          } ${error ? 'border-danger' : 'border-line'} ${className}`}
          {...rest}
        />
        {endAdornment && <div className="absolute inset-y-0 right-1 flex items-center">{endAdornment}</div>}
      </div>
      {error && (
        <p id={errorId} role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
      {hint && (
        <div id={hintId} className="mt-2 text-xs text-muted">
          {hint}
        </div>
      )}
    </div>
  )
}
