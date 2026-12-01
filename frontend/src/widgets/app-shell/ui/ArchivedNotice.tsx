import { useState } from 'react'
import { useWorkspaceTerm } from '@/entities/term'
import { LockIcon } from '@/shared/ui'

/** Slim bar under the masthead while the workspace term is archived (read-only). */
export function ArchivedNotice() {
  const { workspace, terms, select } = useWorkspaceTerm()
  const [busy, setBusy] = useState(false)
  const current = terms.find((t) => !t.isArchived)

  if (!workspace?.isArchived) return null

  async function switchToCurrent() {
    if (!current) return
    setBusy(true)
    try {
      await select(current.id)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div role="status" className="border-b border-line bg-warn-soft text-warn">
      <div className="mx-auto flex min-h-10 max-w-[1280px] flex-wrap items-center gap-x-3 gap-y-1 px-4 py-1.5 text-sm sm:px-6 lg:px-8">
        <LockIcon width={16} height={16} className="shrink-0" />
        <span className="font-medium">You are viewing an archived term. It is read-only.</span>
        {current && (
          <button
            type="button"
            onClick={() => void switchToCurrent()}
            disabled={busy}
            className="font-semibold underline underline-offset-2 hover:no-underline disabled:opacity-60"
          >
            Switch to the current term
          </button>
        )}
      </div>
    </div>
  )
}
