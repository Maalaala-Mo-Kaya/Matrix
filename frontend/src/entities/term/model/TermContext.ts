import { createContext, useContext } from 'react'
import type { Term } from '@/shared/api'

export type TermStatus = 'loading' | 'ready' | 'error'

export interface TermContextValue {
  status: TermStatus
  /** Newest first. */
  terms: Term[]
  /** The global workspace term; null when no term exists yet. */
  workspace: Term | null
  /** True when the workspace term is archived (read-only everywhere). */
  readOnly: boolean
  /** Bumps each time the workspace term changes, so pages can refetch. */
  version: number
  /**
   * Makes `termId` the workspace term. Selecting a newer term archives every
   * older one; resolves with how many were archived.
   */
  select: (termId: string) => Promise<number>
  reload: () => Promise<void>
}

export const TermContext = createContext<TermContextValue | null>(null)

export function useWorkspaceTerm(): TermContextValue {
  const value = useContext(TermContext)
  if (!value) throw new Error('useWorkspaceTerm must be used inside <TermProvider>')
  return value
}

/** Older terms that selecting `target` would archive (flowchart 05, connector S). */
export function termsArchivedBy(target: Term, terms: Term[], workspace: Term | null): Term[] {
  const targetIndex = terms.findIndex((t) => t.id === target.id)
  const workspaceIndex = workspace ? terms.findIndex((t) => t.id === workspace.id) : Number.POSITIVE_INFINITY
  // The list is newest first, so a smaller index means a newer term.
  if (targetIndex < 0 || targetIndex >= workspaceIndex) return []
  return terms.slice(targetIndex + 1).filter((t) => !t.isArchived)
}
