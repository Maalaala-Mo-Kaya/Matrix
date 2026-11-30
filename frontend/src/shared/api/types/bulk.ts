// Pure types (no runtime code): shared by the frontend client and mock-server.

export type Severity = 'block' | 'review' | 'info'
export interface Flag {
  badge: string
  severity: Severity
  message: string
  /** Column the flag points at, so the UI can mark the cell. */
  field?: string
}

export interface Flag {
  badge: string
  severity: Severity
  message: string
  /** Column the flag points at, so the UI can mark the cell. */
  field?: string
}

export interface CheckedRow {
  row_id: string
  values: Record<string, string>
  flags: Flag[]
  /** True when the row has no blocking flag, and every review flag is marked reviewed. */
  ready: boolean
  reviewed: boolean
  use_existing: boolean
  /** Existing subject or teacher id the row matched, when any. */
  match_id: string | null
}
