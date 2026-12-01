import { useEffect, useState } from 'react'
import { configApi, type SubjectRow } from '@/shared/api'
import { errorMessage } from '@/shared/lib'
import { ArrowUpIcon, Button, FormModal, SelectInput, Spinner, useToast, XIcon } from '@/shared/ui'
import { useLookups } from '../../model/lookupsContext'

/**
 * Teacher priority ranking (flowchart 13, connector PR): rank 1 is tried
 * first. If no ranked teacher is free, the engine falls back to the other
 * teachers who can teach the subject.
 */
export function TeacherPriorityModal({ subject, onClose }: { subject: SubjectRow | null; onClose: () => void }) {
  const { data } = useLookups()
  const toast = useToast()
  const [ranked, setRanked] = useState<string[] | null>(null)
  const [pick, setPick] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!subject) return
    let cancelled = false
    configApi
      .teacherPriority(subject.id)
      .then((rows) => {
        if (!cancelled) setRanked(rows.map((r) => r.faculty_id))
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(errorMessage(e))
      })
    return () => {
      cancelled = true
      setRanked(null)
      setError(null)
      setPick('')
    }
  }, [subject])

  const teachers = (data?.faculties ?? []).filter((f) => f.is_active)
  const name = (id: string) => data?.faculties.find((f) => f.id === id)?.name ?? 'Unknown teacher'
  const list = ranked ?? []

  function move(index: number, delta: number) {
    const next = [...list]
    const [item] = next.splice(index, 1)
    next.splice(index + delta, 0, item)
    setRanked(next)
  }

  async function save() {
    if (!subject) return
    setPending(true)
    setError(null)
    try {
      await configApi.saveTeacherPriority(subject.id, list)
      toast.success(`Teacher priority saved for ${subject.code}.`)
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setPending(false)
    }
  }

  return (
    <FormModal
      open={subject !== null}
      title={`Teacher priority · ${subject?.code ?? ''}`}
      description={subject?.title}
      onClose={onClose}
      onSubmit={save}
      pending={pending}
      error={error}
      submitLabel="Save ranking"
    >
      {ranked === null && !error ? (
        <div className="flex justify-center py-6 text-muted">
          <Spinner className="h-6 w-6" />
        </div>
      ) : (
        <>
          {list.length === 0 ? (
            <p className="rounded-lg bg-surface-2 px-4 py-6 text-center text-sm text-muted">No ranked teachers. Generation will use any teacher who can teach this subject.</p>
          ) : (
            <ol className="space-y-2">
              {list.map((id, i) => (
                <li key={id} className="flex items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent-soft text-xs font-bold text-accent">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg">{name(id)}</span>
                  <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${name(id)} up`} className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-fg disabled:opacity-30">
                    <ArrowUpIcon width={16} height={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(i, 1)}
                    disabled={i === list.length - 1}
                    aria-label={`Move ${name(id)} down`}
                    className="rotate-180 rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-fg disabled:opacity-30"
                  >
                    <ArrowUpIcon width={16} height={16} />
                  </button>
                  <button type="button" onClick={() => setRanked(list.filter((x) => x !== id))} aria-label={`Remove ${name(id)}`} className="rounded-lg p-1.5 text-muted hover:bg-brand-red-soft hover:text-danger">
                    <XIcon width={16} height={16} />
                  </button>
                </li>
              ))}
            </ol>
          )}
          <div className="flex items-end gap-2">
            <SelectInput
              label="Add a teacher"
              className="flex-1"
              value={pick}
              onChange={(e) => setPick(e.target.value)}
              placeholder="Choose a teacher"
              options={teachers.filter((t) => !list.includes(t.id)).map((t) => ({ value: t.id, label: t.name }))}
            />
            <Button
              variant="secondary"
              disabled={!pick}
              onClick={() => {
                setRanked([...list, pick])
                setPick('')
              }}
            >
              Add
            </Button>
          </div>
          <p className="text-xs text-muted">
            Ranked teachers may be from any department. Each must still be active, within the unit limit of their employment type, and free at the time.
          </p>
        </>
      )}
    </FormModal>
  )
}
