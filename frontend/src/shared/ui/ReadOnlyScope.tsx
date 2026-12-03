import type { ReactNode } from 'react'
import { ReadOnlyContext } from './ReadOnlyContext'

/** Marks a part of the page as read-only for the signed-in role. */
export function ReadOnlyScope({ readOnly, children }: { readOnly: boolean; children: ReactNode }) {
  return <ReadOnlyContext.Provider value={readOnly}>{children}</ReadOnlyContext.Provider>
}
