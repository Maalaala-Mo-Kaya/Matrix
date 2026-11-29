import { useState, type ReactNode } from 'react'
import { ApiError, configApi, type ConfigResource } from '@/shared/api'
import { errorMessage } from '@/shared/lib'
import { ConfirmDialog, useToast } from '@/shared/ui'

type Kind = 'delete' | 'deactivate' | 'reactivate'

interface Pending<T> {
  kind: Kind
  row: T
  label: string
  usage: Record<string, number>
}

interface Options<T> {
  /** Applies the outcome locally: the updated row, or null when deleted. */
  onDone: (row: T, updated: T | null) => void
  /** Lets a tab take over a refused action (for example Faculty Departure). Return true when handled. */
  onRefused?: (error: ApiError, row: T) => boolean
}

const listUsage = (usage: Record<string, number>) =>
  Object.entries(usage)
    .filter(([, n]) => n > 0)
    .map(([label, n]) => `${n} ${label}`)

/**
 * Delete / Deactivate / Reactivate with the Delete and Deactivate Policy:
 * the usage is shown first; a delete is blocked while anything refers to
 * the record (the API refuses it too).
 */
export function useRecordAction<T extends { id: string }>(resource: ConfigResource, options: Options<T>) {
  const toast = useToast()
  const [pending, setPending] = useState<Pending<T> | null>(null)
  const [busy, setBusy] = useState(false)

  async function request(kind: Kind, row: T, label: string) {
    if (kind === 'reactivate') {
      // Reactivate is a direct toggle with no modal (flowchart 10, 15, 17).
      await run({ kind, row, label, usage: {} })
      return
    }
    const usage = await configApi.usage(resource, row.id).catch(() => ({}))
    setPending({ kind, row, label, usage })
  }

  async function run(p: Pending<T>) {
    setBusy(true)
    try {
      if (p.kind === 'delete') {
        await configApi.remove(resource, p.row.id)
        options.onDone(p.row, null)
        toast.success(`${p.label} deleted.`)
      } else {
        const updated = await configApi.setActive<T>(resource, p.row.id, p.kind === 'reactivate')
        options.onDone(p.row, updated)
        toast.success(`${p.label} ${p.kind === 'reactivate' ? 'reactivated' : 'deactivated'}.`)
      }
      setPending(null)
    } catch (error) {
      setPending(null)
      if (error instanceof ApiError && options.onRefused?.(error, p.row)) return
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  let dialog: ReactNode = null
  if (pending) {
    const uses = listUsage(pending.usage)
    const isDelete = pending.kind === 'delete'
    const blocked = isDelete && uses.length > 0
    dialog = (
      <ConfirmDialog
        open
        title={blocked ? `Cannot delete ${pending.label}` : `${isDelete ? 'Delete' : 'Deactivate'} ${pending.label}?`}
        confirmLabel={blocked ? 'OK' : isDelete ? 'Delete' : 'Deactivate'}
        pending={busy}
        onCancel={() => setPending(null)}
        onConfirm={() => (blocked ? setPending(null) : void run(pending))}
      >
        {blocked ? (
          <p>
            It is still used by {uses.join(', ')}. Records that are referred to are deactivated instead of deleted, so past schedules keep
            pointing to them.
          </p>
        ) : isDelete ? (
          <p>This cannot be undone.</p>
        ) : (
          <>
            <p>
              It will be hidden from dropdowns and skipped by new schedule generation. Past schedules and archives still show it, and existing slots stay
              until the next Re-Generate.
            </p>
            {uses.length > 0 && <p className="mt-2 font-medium text-fg">Currently used by {uses.join(', ')}. They stay as they are.</p>}
          </>
        )}
      </ConfirmDialog>
    )
  }

  return { request, dialog }
}
