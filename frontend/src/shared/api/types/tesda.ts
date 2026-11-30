// Pure types (no runtime code): shared by the frontend client and mock-server.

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
