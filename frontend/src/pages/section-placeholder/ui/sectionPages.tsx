import { AlertTriangleIcon, ArchiveIcon } from '@/shared/ui'
import { SectionPlaceholderPage } from './SectionPlaceholderPage'

export function ProblemReportsPage() {
  return (
    <SectionPlaceholderPage
      icon={<AlertTriangleIcon />}
      title="Problem Reports"
      flowchartPages="22"
      summary="Everything the engine could not place, and the tools to fix it."
      plans={[
        'Open conflicts and slots vacated by faculty departures',
        'Auto-Fill unassigned slots',
        'Manual override with the three-button warning',
        'Finalize the schedule',
      ]}
    />
  )
}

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
