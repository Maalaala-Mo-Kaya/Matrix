import { useId, type ChangeEvent, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { Checkbox as TamaguiCheckbox, Label, Paragraph, Text, ToggleGroup, XStack, YStack } from 'tamagui'
import { CheckIcon } from './icons'

export const INPUT_CLASS =
  'h-10 w-full rounded-lg border border-line bg-surface px-3 text-base text-fg placeholder:text-muted transition-colors duration-200 ease-out focus:border-accent focus:outline-2 focus:outline-offset-0 focus:outline-accent disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-muted aria-invalid:border-danger'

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
        <p id={messageId} role="alert" className="mt-1.5 text-sm text-danger">
          {error}
        </p>
      ) : (
        hint && (
          <p id={messageId} className="mt-1.5 text-sm text-muted">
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

type SelectOption = { value: string; label: string; disabled?: boolean }

interface SelectProps extends Base, Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'> {
  options: SelectOption[]
  /** When given, renders one `<optgroup>` per group instead of the flat `options`. */
  groups?: { label: string; options: SelectOption[] }[]
  /** Text of the empty first option; omit to have no empty option. */
  placeholder?: string
}

function renderOption(o: SelectOption) {
  return (
    <option key={o.value} value={o.value} disabled={o.disabled}>
      {o.label}
    </option>
  )
}

export function SelectInput({ label, hint, error, className, required, options, groups, placeholder, ...select }: SelectProps) {
  return (
    <Field label={label} hint={hint} error={error} required={required} className={className}>
      {({ id, describedBy, invalid }) => (
        <select id={id} aria-describedby={describedBy} aria-invalid={invalid || undefined} required={required} className={`${INPUT_CLASS} pr-8`} {...select}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {groups
            ? groups.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.options.map(renderOption)}
                </optgroup>
              ))
            : options.map(renderOption)}
        </select>
      )}
    </Field>
  )
}

type CheckboxProps = {
  label: ReactNode
  description?: ReactNode
  className?: string
} & Pick<InputHTMLAttributes<HTMLInputElement>, 'checked' | 'onChange' | 'disabled' | 'name' | 'id' | 'required'>

/**
 * Tamagui checkbox with a clickable label. `onChange` keeps the native shape:
 * callers read `e.target.checked`, so we hand them a ChangeEvent-like object.
 */
export function Checkbox({ label, description, className, checked = false, onChange, disabled, name, id, required }: CheckboxProps) {
  const autoId = useId()
  const inputId = id ?? autoId
  const descId = `${inputId}-desc`
  return (
    <div className={className}>
      <XStack items="flex-start" gap={12} minH={44} py={8} opacity={disabled ? 0.6 : 1}>
        <TamaguiCheckbox
          id={inputId}
          name={name}
          width={22} height={22}
          checked={checked}
          disabled={disabled}
          required={required}
          aria-describedby={description ? descId : undefined}
          onCheckedChange={(next) => {
            const value = next === true
            onChange?.({ target: { checked: value, name: name ?? '' }, currentTarget: { checked: value, name: name ?? '' } } as ChangeEvent<HTMLInputElement>)
          }}
          mt={1}
          borderWidth={1}
          borderColor={checked ? 'var(--accent)' : 'var(--line)'}
          bg={checked ? 'var(--accent)' : 'var(--surface)'}
        >
          <TamaguiCheckbox.Indicator>
            <CheckIcon style={{ color: '#fff', width: 14, height: 14 }} />
          </TamaguiCheckbox.Indicator>
        </TamaguiCheckbox>
        <YStack flex={1}>
          <Label htmlFor={inputId} cursor={disabled ? 'not-allowed' : 'pointer'} fontSize={15} fontWeight="500" color="var(--fg)" style={{ lineHeight: '22px' }}>
            {label}
          </Label>
          {description && (
            <Paragraph id={descId} fontSize={13} color="var(--muted)" style={{ lineHeight: '18px' }}>
              {description}
            </Paragraph>
          )}
        </YStack>
      </XStack>
    </div>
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
        <p role="alert" className="mt-1.5 text-sm text-danger">
          {error}
        </p>
      ) : (
        hint && <p className="mt-1.5 text-sm text-muted">{hint}</p>
      )}
    </fieldset>
  )
}

/** Segmented control: a connected track on --surface-2 with a white active segment. Use it for view or mode switches. */
export function SegmentedChoice<T extends string>({
  legend,
  options,
  value,
  onChange,
  hideLegend = false,
}: {
  legend: ReactNode
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  /** Keep the legend for screen readers only (the control is self-explanatory). */
  hideLegend?: boolean
}) {
  const legendId = useId()
  return (
    <div className="max-w-full flex-none">
      <p id={legendId} className={hideLegend ? "sr-only" : "mb-1.5 text-sm font-semibold text-fg"}>
        {legend}
      </p>
      <ToggleGroup
        type="single"
        orientation="horizontal"
        aria-labelledby={legendId}
        value={value}
        disableDeactivation
        onValueChange={(next: string) => {
          if (next) onChange(next as T)
        }}
        flexDirection="row"
        flexWrap="wrap"
        self="flex-start"
        p={3}
        gap={2}
        bg="var(--surface-2)"
        rounded={10}
      >
        {options.map((o) => {
          const selected = value === o.value
          return (
            <ToggleGroup.Item
              key={o.value}
              value={o.value}
              cursor="pointer"
              items="center"
              justify="center"
              width="auto"
              height="auto"
              minH={36}
              px={14}
              rounded={8}
              borderWidth={0}
              bg={selected ? 'var(--surface)' : 'transparent'}
              boxShadow={selected ? '0 1px 2px rgba(11, 26, 63, 0.14)' : 'none'}
            >
              <Text whiteSpace="nowrap" fontSize={15} fontWeight="600" color={selected ? 'var(--fg)' : 'var(--muted)'}>
                {o.label}
              </Text>
            </ToggleGroup.Item>
          )
        })}
      </ToggleGroup>
    </div>
  )
}
