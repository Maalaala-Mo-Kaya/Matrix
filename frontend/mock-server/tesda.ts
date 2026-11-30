// DEV ONLY: TESDA Placement (flowchart 21). Places one TESDA batch's classes
// when its dates are saved or changed, or when a block joins a dated batch.
// Pure, no Node imports (the in-browser mock uses it too).

import { runEngine } from './engine.ts'
import type { SchoolData } from './school.ts'

export interface PlacementSummary {
  /**
   * placed: the batch was placed; released: dates pending, so its automated
   * slots were removed; archived: the term is read-only; waiting: the term
   * has no schedule yet, so Generate places the batch.
   */
  status: 'placed' | 'released' | 'archived' | 'waiting'
  batchId: string
  placedClasses: number
  /** Borrowed regular slots moved to their standby room. */
  movedSlots: number
  /** Problems logged by this placement (open in Problem Reports). */
  problems: number
  /** Automated slots of the batch removed before placing (a re-placement) or because dates were cleared. */
  clearedSlots: number
}

/** Reasons a placement logs and clears again on a re-placement (not Faculty Departure). */
const PLACEMENT_REASONS = new Set(['No Room Available', 'No Qualified Teacher Available', 'Schedule Clash', 'No Curriculum', 'Subject Not Offered'])

/**
 * Flowchart 21: clear the batch's automated slots (locked ones stay), then
 * place its blocks around the existing schedule in one step. Returns the new
 * data (null when nothing changed) and a summary.
 */
export function placeTesdaBatch(
  db: SchoolData,
  batchId: string,
  newId: () => string,
  nowMs: number,
): { next: SchoolData | null; summary: PlacementSummary } {
  const empty = (status: PlacementSummary['status']): PlacementSummary => ({ status, batchId, placedClasses: 0, movedSlots: 0, problems: 0, clearedSlots: 0 })
  const batch = db.tesda_batches.find((b) => b.id === batchId)
  const term = db.academic_terms.find((t) => t.id === batch?.term_id)
  if (!batch || !term) return { next: null, summary: empty('released') }
  if (term.is_archived) return { next: null, summary: empty('archived') }

  const blockIds = new Set(
    db.blocks
      .filter((b) => b.is_active && b.course_id === batch.course_id && b.year_level === batch.year_level && b.semester_type_id === term.semester_type_id)
      .map((b) => b.id),
  )
  const isCleared = (s: SchoolData['schedule_entries'][number]) =>
    s.term_id === term.id && !s.is_manual_override && (s.batch_id === batch.id || blockIds.has(s.block_id))
  const clearedSlots = db.schedule_entries.filter(isCleared).length
  const cleared: SchoolData = {
    ...db,
    schedule_entries: db.schedule_entries.filter((s) => !isCleared(s)),
    schedule_exceptions: db.schedule_exceptions.filter(
      (e) => !(e.term_id === term.id && e.status === 'Open' && e.block_id && blockIds.has(e.block_id) && PLACEMENT_REASONS.has(e.reason)),
    ),
  }
  const changed = (summary: PlacementSummary, next: SchoolData) => ({
    next: { ...next, academic_terms: next.academic_terms.map((t) => (t.id === term.id ? { ...t, finalized_at: null } : t)) },
    summary,
  })

  // Pending dates hold no rooms: release the batch's automated slots.
  if (!batch.start_date || !batch.end_date) {
    return clearedSlots > 0 ? changed({ ...empty('released'), clearedSlots }, cleared) : { next: null, summary: empty('released') }
  }
  // TESDA is placed after the regular schedule exists; before that, Generate places it.
  if (!cleared.schedule_entries.some((s) => s.term_id === term.id)) {
    return clearedSlots > 0 ? changed({ ...empty('waiting'), clearedSlots }, cleared) : { next: null, summary: empty('waiting') }
  }
  if (blockIds.size === 0) return clearedSlots > 0 ? changed({ ...empty('placed'), clearedSlots }, cleared) : { next: null, summary: empty('placed') }

  const result = runEngine(cleared, term, newId, new Date(nowMs).toISOString(), { onlyBlockIds: blockIds })
  const next: SchoolData = {
    ...cleared,
    schedule_entries: [...cleared.schedule_entries.filter((s) => s.term_id !== term.id), ...result.entries],
    schedule_exceptions: [...cleared.schedule_exceptions, ...result.exceptions],
  }
  return changed(
    { status: 'placed', batchId, placedClasses: result.placedItems, movedSlots: result.movedSlots, problems: result.exceptions.length, clearedSlots },
    next,
  )
}

/** Flowchart 21 entry from BLOCKS: the dated batches of a block's course and year level. */
export function batchesForBlock(db: SchoolData, blockId: string): string[] {
  const block = db.blocks.find((b) => b.id === blockId)
  if (!block) return []
  return db.tesda_batches
    .filter((tb) => {
      const term = db.academic_terms.find((t) => t.id === tb.term_id)
      return tb.course_id === block.course_id && tb.year_level === block.year_level && term && !term.is_archived && term.semester_type_id === block.semester_type_id
    })
    .map((tb) => tb.id)
}
