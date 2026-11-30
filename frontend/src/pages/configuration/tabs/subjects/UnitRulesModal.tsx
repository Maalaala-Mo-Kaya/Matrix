import { useState } from 'react'
import { ApiError, configApi } from '@/shared/api'
import { errorMessage } from '@/shared/lib'
import { FormModal, TextInput, useToast } from '@/shared/ui'
import { useLookups } from '../../model/lookupsContext'

/**
 * Unit rules (flowchart 13, connector U): hours per lecture unit and per lab
 * unit. Edited, never added or deleted. Mount it only while open, so it
 * starts from the saved values each time.
 */
export function UnitRulesModal({ onClose }: { onClose: () => void }) {
  const { data, reload } = useLookups()
  const toast = useToast()
  const hours = (type: 'lecture' | 'lab') => String(data?.unit_rules.find((r) => r.unit_type === type)?.hours_per_unit ?? '')
  const [form, setForm] = useState(() => ({ lecture: hours('lecture'), lab: hours('lab') }))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function save() {
    setPending(true)
    try {
      await configApi.saveUnitRules(Number(form.lecture), Number(form.lab))
      reload()
      toast.success('Unit rules saved.')
      onClose()
    } catch (error) {
      if (error instanceof ApiError && error.field) setErrors({ [error.field]: error.message })
      else setFormError(errorMessage(error))
    } finally {
      setPending(false)
    }
  }

  return (
    <FormModal open title="Unit rules" description="How many weekly contact hours one unit means." onClose={onClose} onSubmit={save} pending={pending} error={formError} size="sm">
      <div className="grid grid-cols-2 gap-3">
        <TextInput label="Hours per lecture unit" type="number" min={0.5} step={0.5} required value={form.lecture} onChange={(e) => setForm((f) => ({ ...f, lecture: e.target.value }))} error={errors.lecture} />
        <TextInput label="Hours per lab unit" type="number" min={0.5} step={0.5} required value={form.lab} onChange={(e) => setForm((f) => ({ ...f, lab: e.target.value }))} error={errors.lab} />
      </div>
      <p className="text-xs text-muted">Lecture and lab hours are worked out separately: units × hours per unit.</p>
    </FormModal>
  )
}
