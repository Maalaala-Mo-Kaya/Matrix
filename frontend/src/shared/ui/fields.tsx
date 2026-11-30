import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'

export const INPUT_CLASS =
  'h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-sm text-fg placeholder:text-muted transition focus:border-accent focus:outline-none focus:ring-3 focus:ring-focus disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-muted aria-invalid:border-danger'

interface FieldProps {
  label: ReactNode
  /** Small help line under the input. */
  hint?: ReactNode
  error?: string | null
  required?: boolean
  className?: string
  /** Renders the input; receives the ids to wire label, hint and error. */
  children: (ids: { id: string; describedBy: string | undefined; invalid: boolean }) => ReactNode
}

/** Label above, input, then hint or error below (the error replaces the hint). */
export function Field({ label, hint, error, required, className = '', children }: FieldProps) {
  const id = useId()
  const messageId = `${id}-msg`
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-fg">
        {label}
        {required && (
          <span aria-hidden="true" className="ml-0.5 text-brand-red">
            *
          </span>
        )}
      </label>
      {children({ id, describedBy: error || hint ? messageId : undefined, invalid: Boolean(error) })}
      {error ? (
        <p id={messageId} role="alert" className="mt-1.5 text-xs font-medium text-danger">
          {error}
        </p>
      ) : (
        hint && (
          <p id={messageId} className="mt-1.5 text-xs text-muted">
            {hint}
          </p>
        )
      )}
    </div>
  )
}

type Base = { label: ReactNode; hint?: ReactNode; error?: string | null; className?: string }

export function TextInput({ label, hint, error, className, required, ...input }: Base & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Field label={label} hint={hint} error={error} required={required} className={className}>
      {({ id, describedBy, invalid }) => (
        <input id={id} aria-describedby={describedBy} aria-invalid={invalid || undefined} required={required} className={INPUT_CLASS} {...input} />
      )}
    </Field>
  )
}

export function TextArea({ label, hint, error, className, required, ...input }: Base & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <Field label={label} hint={hint} error={error} required={required} className={className}>
      {({ id, describedBy, invalid }) => (
        <textarea
          id={id}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          required={required}
          className={`${INPUT_CLASS} h-auto min-h-20 py-2.5`}
          {...input}
        />
      )}
    </Field>
  )
}

interface SelectProps extends Base, Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'> {
  options: { value: string; label: string; disabled?: boolean }[]
  /** Text of the empty first option; omit to have no empty option. */
  placeholder?: string
}

export function SelectInput({ label, hint, error, className, required, options, placeholder, ...select }: SelectProps) {
  return (
    <Field label={label} hint={hint} error={error} required={required} className={className}>
      {({ id, describedBy, invalid }) => (
        <select id={id} aria-describedby={describedBy} aria-invalid={invalid || undefined} required={required} className={`${INPUT_CLASS} pr-8`} {...select}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((o) => (
            <option key={o.value} value={o.value} disabled={o.disabled}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  )
}

interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode
  description?: ReactNode
}

export function Checkbox({ label, description, className = '', ...input }: CheckboxProps) {
  const id = useId()
  return (
    <label htmlFor={id} className={`flex cursor-pointer items-start gap-3 ${className}`}>
      <input id={id} type="checkbox" className="mt-0.5 h-[18px] w-[18px] shrink-0 accent-[var(--accent-solid)]" {...input} />
      <span className="text-sm">
        <span className="font-medium text-fg">{label}</span>
        {description && <span className="block text-xs text-muted">{description}</span>}
      </span>
    </label>
  )
}

interface CheckboxGroupProps {
  legend: ReactNode
  options: { value: string; label: string; hint?: string }[]
  value: string[]
  onChange: (value: string[]) => void
  error?: string | null
  hint?: ReactNode
  disabled?: boolean
  columns?: 1 | 2 | 3
}

/** A fieldset of checkboxes bound to a list of values. */
export function CheckboxGroup({ legend, options, value, onChange, error, hint, disabled, columns = 2 }: CheckboxGroupProps) {
  const cols = { 1: '', 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3' }[columns]
  return (
    <fieldset disabled={disabled} className="disabled:opacity-60">
      <legend className="mb-2 text-sm font-semibold text-fg">{legend}</legend>
      <div className={`grid gap-2 ${cols}`}>
        {options.map((o) => (
          <Checkbox
            key={o.value}
            label={o.label}
            description={o.hint}
            checked={value.includes(o.value)}
            onChange={(e) => onChange(e.target.checked ? [...value, o.value] : value.filter((v) => v !== o.value))}
          />
        ))}
      </div>
      {error ? (
        <p role="alert" className="mt-1.5 text-xs font-medium text-danger">
          {error}
        </p>
      ) : (
        hint && <p className="mt-1.5 text-xs text-muted">{hint}</p>
      )}
    </fieldset>
  )
}

/** Two-option or three-option segmented choice (for example "Named shift / Custom times"). */
export function SegmentedChoice<T extends string>({
  legend,
  options,
  value,
  onChange,
}: {
  legend: ReactNode
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold text-fg">{legend}</legend>
      <div role="radiogroup" className="inline-flex flex-wrap rounded-xl border border-line bg-surface-2 p-1">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={`h-9 rounded-lg px-3.5 text-sm font-medium transition ${
              value === o.value ? 'bg-surface text-accent shadow-card' : 'text-muted hover:text-fg'
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
