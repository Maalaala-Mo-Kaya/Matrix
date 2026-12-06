import { useCallback, useEffect, useRef, useState } from 'react'
import { configApi, type CheckedRow } from '@/shared/api'
import { errorMessage } from '@/shared/lib'

export interface StagedInput {
  row_id: string
  values: Record<string, string>
  reviewed: boolean
  use_existing: boolean
}

interface Saved {
  meta: Record<string, string>
  rows: StagedInput[]
}

/**
 * A bulk-upload batch (flowchart 14 / 15A): the parsed rows, live re-checks
 * after every edit, and resume — an unsaved batch is kept in this browser
 * until it is saved or cancelled.
 */
export function useStaging(kind: 'curriculum' | 'faculty', columns: readonly string[]) {
  const storageKey = `matrix.staging.${kind}`
  const [saved] = useState<Saved | null>(() => {
    try {
      const raw = localStorage.getItem(storageKey)
      return raw ? (JSON.parse(raw) as Saved) : null
    } catch {
      return null
    }
  })
  const [meta, setMeta] = useState<Record<string, string>>(saved?.meta ?? {})
  const [inputs, setInputs] = useState<StagedInput[]>(saved?.rows ?? [])
  const [checked, setChecked] = useState<{ rows: CheckedRow[]; can_save: boolean } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)
  const seq = useRef(0)

  // Persist so an unfinished batch can be resumed.
  useEffect(() => {
    if (inputs.length === 0) localStorage.removeItem(storageKey)
    else localStorage.setItem(storageKey, JSON.stringify({ meta, rows: inputs } satisfies Saved))
  }, [inputs, meta, storageKey])

  // Live re-validation, debounced, against the database and the other rows.
  useEffect(() => {
    if (inputs.length === 0) return
    const id = ++seq.current
    const timer = window.setTimeout(() => {
      setChecking(true)
      configApi
        .bulkCheck(kind, { ...meta, rows: inputs })
        .then((result) => {
          if (id === seq.current) {
            setChecked(result)
            setError(null)
          }
        })
        .catch((e: unknown) => {
          if (id === seq.current) setError(errorMessage(e))
        })
        .finally(() => {
          if (id === seq.current) setChecking(false)
        })
    }, 250)
    return () => window.clearTimeout(timer)
  }, [inputs, meta, kind])

  /**
   * Loads one or more tables (CSV or Excel files). Each table's first row is the header and
   * columns are matched by name. All files load, or none: the first unusable file is reported.
   */
  const loadTables = useCallback(
    (tables: { name: string; rows: string[][] }[]): string | null => {
      const stamp = Date.now().toString(36)
      const loaded: StagedInput[] = []
      for (const [fileIndex, table] of tables.entries()) {
        const where = tables.length > 1 ? `${table.name}: ` : ''
        if (table.rows.length < 2) return `${where}The file has no data rows. Check that it has a header row.`
        const header = table.rows[0].map((h) => h.toLowerCase().replace(/[\s-]+/g, '_'))
        const missing = columns.filter((c) => !header.includes(c))
        if (missing.length === columns.length) return `${where}No known columns found. Expected: ${columns.join(', ')}.`
        loaded.push(
          ...table.rows.slice(1).map((cells, i) => ({
            row_id: `r${stamp}-${fileIndex}-${i}`,
            values: Object.fromEntries(columns.map((c) => [c, cells[header.indexOf(c)] ?? ''])),
            reviewed: false,
            use_existing: false,
          })),
        )
      }
      setChecked(null)
      setInputs(loaded)
      return null
    },
    [columns],
  )

  /** Loads rows that are already keyed by column (for example read from a prospectus photo). */
  const loadRows = useCallback(
    (rows: Record<string, string>[]) => {
      const stamp = Date.now().toString(36)
      setChecked(null)
      setInputs(
        rows.map((row, i) => ({
          row_id: `p${stamp}-${i}`,
          values: Object.fromEntries(columns.map((c) => [c, row[c] ?? ''])),
          reviewed: false,
          use_existing: false,
        })),
      )
    },
    [columns],
  )

  const edit = (rowId: string, key: string, value: string) =>
    setInputs((rows) => rows.map((r) => (r.row_id === rowId ? { ...r, values: { ...r.values, [key]: value }, reviewed: false, use_existing: false } : r)))
  const remove = (rowId: string) => setInputs((rows) => rows.filter((r) => r.row_id !== rowId))
  const review = (rowId: string, reviewed: boolean) => setInputs((rows) => rows.map((r) => (r.row_id === rowId ? { ...r, reviewed } : r)))
  const useExisting = (rowId: string, use: boolean) => setInputs((rows) => rows.map((r) => (r.row_id === rowId ? { ...r, use_existing: use } : r)))
  const clear = () => {
    setInputs([])
    setChecked(null)
    setError(null)
  }

  // Show the checked rows in the user's order, merged with any edits not yet re-checked.
  const rows: CheckedRow[] = inputs.map((input) => {
    const result = checked?.rows.find((r) => r.row_id === input.row_id)
    return result
      ? { ...result, values: input.values, reviewed: input.reviewed, use_existing: result.use_existing && input.use_existing }
      : { ...input, flags: [], ready: false, match_id: null }
  })
  const upToDate = checked !== null && !checking && checked.rows.length === inputs.length

  return {
    meta,
    setMeta,
    inputs,
    rows,
    resumed: saved !== null && saved.rows.length > 0,
    canSave: upToDate && checked.can_save,
    checking,
    error,
    loadTables,
    loadRows,
    edit,
    remove,
    review,
    useExisting,
    clear,
    flaggedCount: rows.filter((r) => !r.ready).length,
  }
}
