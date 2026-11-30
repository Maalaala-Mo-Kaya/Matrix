import { AlertTriangleIcon, ArchiveIcon, SparkIcon } from '@/shared/ui'
import { SectionPlaceholderPage } from './SectionPlaceholderPage'

export function GeneratePage() {
  return (
    <SectionPlaceholderPage
      icon={<SparkIcon />}
      title="Generate Schedule"
      flowchartPages="18–20"
      summary="Checks the setup, then places rooms, teachers and times for every block of the workspace term."
      plans={[
        'Prerequisite check with links to whatever is missing',
        'Generate, or re-generate while keeping locked manual fixes',
        'Master schedule grid by room, teacher and block',
      ]}
    />
  )
}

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
