import { ArchiveIcon } from '@/shared/ui'
import { SectionPlaceholderPage } from './SectionPlaceholderPage'

export function ArchivesPage() {
  return (
    <SectionPlaceholderPage
      icon={<ArchiveIcon />}
      title="Archives"
      flowchartPages="23"
      summary="Browse any term's schedule read-only and export it."
      plans={[
        'Preview the schedule of the active or a past term',
        'Master Room-by-Room, Room, Teacher and Block CSV exports',
        'Term-stamped file names',
      ]}
    />
  )
}
