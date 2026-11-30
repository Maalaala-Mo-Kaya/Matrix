// DEV ONLY parity tool: runs the TypeScript mock engine and validator on a SchoolData JSON file.
//
//   node run_ts_engine.mjs <school.json> [--only-blocks id1,id2] [--workspace-term id]
//
// Uses a counter-based newId ("1", "2", ...) and a fixed `now`, so the Python engine can be fed
// the same inputs. Prints one JSON document on stdout. The mock's TypeScript is loaded through
// Node's native type stripping (its imports already carry .ts extensions).

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const mock = resolve(here, '../../../frontend/mock-server')
const { runEngine } = await import(`file:///${resolve(mock, 'engine.ts').replaceAll('\\', '/')}`)
const { validateSchedule } = await import(`file:///${resolve(mock, 'schedule.ts').replaceAll('\\', '/')}`)
const { listTerms } = await import(`file:///${resolve(mock, 'school.ts').replaceAll('\\', '/')}`)

export const FIXED_NOW = '2026-01-01T00:00:00.000Z'

const args = process.argv.slice(2)
const file = args.find((a) => !a.startsWith('--'))
const option = (name) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}
if (!file) {
  console.error('usage: node run_ts_engine.mjs <school.json> [--only-blocks id1,id2]')
  process.exit(2)
}

const db = JSON.parse(readFileSync(file, 'utf8'))
const termId = option('--workspace-term') ?? listTerms(db).workspaceTermId
const term = db.academic_terms.find((t) => t.id === termId)
if (!term) {
  console.error('no workspace term')
  process.exit(2)
}
const only = option('--only-blocks')
const onlyBlockIds = only === undefined ? undefined : new Set(only.split(',').filter(Boolean))

let counter = 0
const newId = () => String((counter += 1))

const result = runEngine(db, term, newId, FIXED_NOW, onlyBlockIds ? { onlyBlockIds } : {})

// Validate the term's result the way the Master Schedule does: the term's slots are the result.
const after = {
  ...db,
  schedule_entries: [...db.schedule_entries.filter((s) => s.term_id !== term.id), ...result.entries],
  schedule_exceptions: result.exceptions,
}
const violations = validateSchedule({ ...after, workspace: { term_id: term.id } }).violations

process.stdout.write(
  JSON.stringify({
    term_id: term.id,
    entries: result.entries,
    exceptions: result.exceptions,
    placed_items: result.placedItems,
    moved_slots: result.movedSlots,
    violations,
  }),
)
