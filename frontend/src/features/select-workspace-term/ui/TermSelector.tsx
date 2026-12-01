import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router'
import { termsArchivedBy, useWorkspaceTerm } from '@/entities/term'
import type { Term } from '@/shared/api'
import { CalendarIcon, CheckIcon, ChevronDownIcon, ConfirmDialog, LockIcon, Spinner } from '@/shared/ui'

/**
 * The global term bar (flowchart 03 step 1.4 and 05 connector S). Lists terms
 * newest first. Picking a newer term asks first, because it archives every
 * older term; picking an older term opens it read-only. `tone="ink"` styles the
 * trigger for the dark masthead; the listbox stays a white menu.
 */
export function TermSelector({ tone = 'default', dropUp = false }: { tone?: 'default' | 'ink'; dropUp?: boolean }) {
  const { status, terms, workspace, select, reload } = useWorkspaceTerm()
  const [open, setOpen] = useState(false)
  const [pendingTerm, setPendingTerm] = useState<Term | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const listId = useId()
  const onInk = tone === 'ink'
  const triggerSkin = onInk
    ? 'border border-white/25 bg-transparent text-white hover:bg-ink-2'
    : 'border border-line bg-surface text-fg hover:bg-surface-2'

  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  async function apply(term: Term) {
    setSaving(true)
    setError(null)
    try {
      await select(term.id)
      setPendingTerm(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not switch the term.')
    } finally {
      setSaving(false)
    }
  }

  function choose(term: Term) {
    setOpen(false)
    if (term.id === workspace?.id) return
    if (termsArchivedBy(term, terms, workspace).length > 0) setPendingTerm(term)
    else void apply(term)
  }

  if (status === 'loading') {
    return (
      <div className={`flex h-10 items-center gap-2 rounded-lg px-3 text-sm ${onInk ? 'border border-white/25 text-white/75' : 'border border-line bg-surface text-muted'}`}>
        <Spinner className="h-4 w-4" /> <span className="max-sm:sr-only">Loading terms</span>
      </div>
    )
  }

  if (status === 'error') {
    return (
      <button
        type="button"
        onClick={() => void reload()}
        className={`h-10 rounded-lg px-3 text-sm font-semibold ${onInk ? 'border border-white/25 text-white hover:bg-ink-2' : 'border border-line bg-surface text-danger hover:bg-surface-2'}`}
      >
        Terms failed to load · Retry
      </button>
    )
  }

  if (!workspace) {
    return (
      <Link
        to="/configuration?tab=terms"
        className={`inline-flex h-10 items-center gap-2 rounded-lg border border-dashed px-3 text-sm font-semibold ${onInk ? 'border-accent-on-ink text-accent-on-ink hover:bg-ink-2' : 'border-accent/60 bg-accent-soft text-accent'}`}
      >
        <CalendarIcon width={16} height={16} />
        No term yet · Create one
      </Link>
    )
  }

  const archiving = pendingTerm ? termsArchivedBy(pendingTerm, terms, workspace) : []

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
        disabled={saving}
        className={`inline-flex h-10 max-w-[min(22rem,52vw)] items-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors duration-200 ease-out disabled:opacity-60 ${triggerSkin}`}
      >
        {saving ? (
          <Spinner className="h-4 w-4" />
        ) : workspace.isArchived ? (
          <LockIcon width={16} height={16} className="shrink-0" />
        ) : (
          <CalendarIcon width={16} height={16} className={`shrink-0 ${onInk ? 'text-accent-on-ink' : 'text-accent'}`} />
        )}
        <span className="truncate">
          <span className="sr-only">Workspace term: </span>
          <span className="tabular">{workspace.label}</span>
        </span>
        <ChevronDownIcon width={16} height={16} className={`shrink-0 ${onInk ? 'text-white/75' : 'text-muted'}`} />
      </button>

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Choose the workspace term"
          className={`absolute z-30 max-h-80 overflow-auto ${dropUp ? 'bottom-full left-0 mb-2 w-full' : 'right-0 mt-2 w-72'} rounded-xl border border-line bg-surface p-1.5 text-fg shadow-card`}
        >
          {terms.map((term) => {
            const selected = term.id === workspace.id
            return (
              <li key={term.id} role="option" aria-selected={selected}>
                <button
                  type="button"
                  onClick={() => choose(term)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-base transition-colors duration-200 ease-out ${
                    selected ? 'bg-accent-soft text-accent' : 'text-fg hover:bg-surface-2'
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">AY {term.academicYear}</span>
                    <span className={`block text-sm ${selected ? 'text-accent' : 'text-muted'}`}>
                      {term.semesterName}
                      {term.isArchived && ' · Archived'}
                    </span>
                  </span>
                  {selected ? (
                    <CheckIcon width={16} height={16} />
                  ) : (
                    term.isArchived && <LockIcon width={14} height={14} className="text-muted" />
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {error && (
        <p role="alert" className="absolute right-0 mt-2 w-72 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      <ConfirmDialog
        open={pendingTerm !== null}
        title={`Switch to ${pendingTerm?.label ?? ''}?`}
        confirmLabel="Switch and archive"
        pending={saving}
        onConfirm={() => pendingTerm && void apply(pendingTerm)}
        onCancel={() => setPendingTerm(null)}
      >
        <p>
          This is a newer term, so {archiving.length === 1 ? 'this older term becomes' : `these ${archiving.length} older terms become`}{' '}
          archived and read-only. Their schedules stay available in Archives.
        </p>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-fg">
          {archiving.map((t) => (
            <li key={t.id}>{t.label}</li>
          ))}
        </ul>
      </ConfirmDialog>
    </div>
  )
}
