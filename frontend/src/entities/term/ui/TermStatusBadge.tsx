import type { Term } from '@/shared/api'
import { Badge, LockIcon } from '@/shared/ui'

/** "Active" for the editable workspace term, "Archived · read-only" otherwise. */
export function TermStatusBadge({ term }: { term: Term }) {
  return term.isArchived ? (
    <Badge tone="neutral" icon={<LockIcon width={12} height={12} />}>
      Archived · read-only
    </Badge>
  ) : (
    <Badge tone="ok">Active</Badge>
  )
}
