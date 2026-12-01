import { useEffect, useState } from 'react'
import { api, type RecoveryQuestion } from '@/shared/api'
import { errorMessage } from '@/shared/lib'
import { ChangePasswordForm } from '@/features/change-password'
import { Button, ConfirmDialog, KeyIcon, PlusIcon, Section, SectionHeader, Skeleton, TextInput, useToast, XIcon } from '@/shared/ui'
import { Panel } from '../ui/Panel'

interface Draft {
  id?: string
  text: string
  answer: string
}

/**
 * The security questions used by Forgot Password. The system sets them at
 * install; the administrator edits them here. Answers are write-only: they
 * are never shown, so saving needs every answer typed again.
 */
export function SecurityTab() {
  return (
    <div className="space-y-6">
      <ChangePasswordCard />
      <SecurityQuestionsPanel />
    </div>
  )
}

/** Change the password while signed in. */
function ChangePasswordCard() {
  return (
    <Section aria-labelledby="change-password-title" className="p-4 sm:p-6">
      <SectionHeader
        titleId="change-password-title"
        title="Change password"
        description="Other devices and browsers are signed out when you change it. You stay signed in here."
      />
      <div className="mt-5">
        <ChangePasswordForm />
      </div>
    </Section>
  )
}

function SecurityQuestionsPanel() {
  const toast = useToast()
  const [current, setCurrent] = useState<RecoveryQuestion[] | null>(null)
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api
      .getRecoveryQuestions()
      .then((r) => setCurrent(r.questions))
      .catch((e: unknown) => setError(errorMessage(e)))
  }, [])

  const startEditing = () => {
    setDrafts((current ?? []).map((q) => ({ id: q.id, text: q.text, answer: '' })))
    setError(null)
    setEditing(true)
  }
  const setDraft = (i: number, patch: Partial<Draft>) => setDrafts((d) => d.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  const incomplete = drafts.some((d) => !d.text.trim() || !d.answer.trim())

  async function save() {
    setSaving(true)
    try {
      const saved = await api.saveRecoveryQuestions(drafts)
      setCurrent(saved)
      setEditing(false)
      setConfirm(false)
      toast.success('Security questions saved.')
    } catch (e) {
      setConfirm(false)
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Panel
      title="Security Questions"
      description="Forgot Password asks these questions. Three wrong attempts lock recovery for 5 minutes. Answers are compared ignoring letter case and extra spaces."
      actions={!editing && current ? <Button onClick={startEditing}>Edit questions</Button> : undefined}
      error={error}
      inset
    >
      {!current ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : !editing ? (
        <ol className="divide-y divide-line border-y border-line">
          {current.map((q, i) => (
            <li key={q.id} className="flex items-center gap-3 py-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent-soft text-sm font-bold text-accent">{i + 1}</span>
              <span className="min-w-0 flex-1 text-sm font-medium text-fg">{q.text}</span>
              <span className="inline-flex items-center gap-1 text-xs text-muted">
                <KeyIcon width={14} height={14} /> Answer hidden
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (!incomplete) setConfirm(true)
          }}
        >
          <p className="rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">Type every answer again: saved answers are never shown. Saving also resets any recovery lockout.</p>
          {drafts.map((d, i) => (
            <fieldset key={d.id ?? `new-${i}`} className="grid min-w-0 gap-3 border-0 border-b border-line p-0 pb-4 sm:grid-cols-[1fr_16rem_auto] sm:items-end">
              <legend className="mb-2 p-0 text-sm font-semibold text-fg">Question {i + 1}</legend>
              <TextInput label="Question" required value={d.text} onChange={(e) => setDraft(i, { text: e.target.value })} />
              <TextInput label="Answer" required type="password" autoComplete="new-password" value={d.answer} onChange={(e) => setDraft(i, { answer: e.target.value })} />
              <button
                type="button"
                onClick={() => setDrafts((all) => all.filter((_, j) => j !== i))}
                disabled={drafts.length <= 1}
                aria-label={`Remove question ${i + 1}`}
                className="mb-1 rounded-lg p-2 text-muted hover:bg-brand-red-soft hover:text-danger disabled:opacity-30"
              >
                <XIcon />
              </button>
            </fieldset>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="secondary" disabled={drafts.length >= 5} onClick={() => setDrafts((d) => [...d, { text: '', answer: '' }])}>
              <PlusIcon width={16} height={16} /> Add question
            </Button>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setEditing(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={incomplete}>
                Save questions
              </Button>
            </div>
          </div>
          <p className="text-xs text-muted">1 to 5 questions. Every question needs an answer.</p>
        </form>
      )}

      <ConfirmDialog open={confirm} title="Replace the security questions?" confirmLabel="Save" pending={saving} onCancel={() => setConfirm(false)} onConfirm={() => void save()}>
        Forgot Password will ask the new questions from now on.
      </ConfirmDialog>
    </Panel>
  )
}
