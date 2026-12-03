import { useCallback, useState } from 'react'
import { ApiError, type ConfigResource } from '@/shared/api'
import { configApi } from '@/shared/api'
import { errorMessage } from '@/shared/lib'
import { useToast } from '@/shared/ui'

interface EditorOptions<T, F> {
  /** Form values for a new record. */
  empty: () => F
  /** Form values from an existing record. */
  toForm: (row: T) => F
  /** Request body from the form. */
  toBody: (form: F, row: T | null) => Record<string, unknown>
  /** Called with the saved row (immediate save). */
  onSaved: (row: T, isNew: boolean) => void
  /** Toast text, for example "Building". */
  noun: string
  /** Custom save (for example a bulk create); defaults to create/update. */
  save?: (form: F, row: T | null) => Promise<T>
}

/**
 * State for an add/edit modal: which record, the form, field errors from the
 * API (400 with `field`), a form-level error, and save in progress.
 */
export function useEditor<T extends { id: string }, F>(resource: ConfigResource, options: EditorOptions<T, F>) {
  const toast = useToast()
  const [target, setTarget] = useState<T | 'new' | null>(null)
  const [form, setForm] = useState<F>(options.empty)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const open = useCallback(
    (row: T | null) => {
      setTarget(row ?? 'new')
      setForm(row ? options.toForm(row) : options.empty())
      setFieldErrors({})
      setFormError(null)
    },
    // The option callbacks are stable enough for this use; reading them fresh each open is fine.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  const close = useCallback(() => setTarget(null), [])

  const set = useCallback(<K extends keyof F>(key: K, value: F[K]) => {
    setForm((f) => ({ ...f, [key]: value }))
    setFieldErrors((e) => {
      if (!(key as string in e)) return e
      const next = { ...e }
      delete next[key as string]
      return next
    })
  }, [])

  async function submit() {
    if (target === null) return
    const row = target === 'new' ? null : target
    setPending(true)
    setFieldErrors({})
    setFormError(null)
    try {
      let restored = false
      let saved: T
      if (options.save) {
        saved = await options.save(form, row)
      } else if (row) {
        saved = await configApi.update<T>(resource, row.id, options.toBody(form, row))
      } else {
        const result = await configApi.createResult<T>(resource, options.toBody(form, null))
        saved = result.row
        restored = result.restored === true
      }
      options.onSaved(saved, row === null)
      toast.success(`${options.noun} ${restored ? 'restored' : row ? 'updated' : 'added'}.`)
      setTarget(null)
    } catch (error) {
      if (error instanceof ApiError && error.field) setFieldErrors({ [error.field]: error.message })
      else setFormError(errorMessage(error))
    } finally {
      setPending(false)
    }
  }

  return {
    isOpen: target !== null,
    isNew: target === 'new',
    row: target === 'new' || target === null ? null : target,
    form,
    set,
    setForm,
    errors: fieldErrors,
    formError,
    pending,
    open,
    close,
    submit,
  }
}
