import type { ReactNode } from 'react'
import { AlertTriangleIcon, ArchiveIcon, GridIcon, SlidersIcon, SparkIcon } from '@/shared/ui'

export interface NavItem {
  to: string
  label: string
  icon: ReactNode
  /** Shown under the page title in the top bar. */
  description: string
}

/** The Hub's navigation (flowchart 01 and 03): every part opens from here. */
export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: <GridIcon />, description: 'Overview of the workspace term' },
  {
    to: '/configuration',
    label: 'Configuration',
    icon: <SlidersIcon />,
    description: 'Terms, buildings, courses, subjects, faculties and rooms',
  },
  {
    to: '/generate',
    label: 'Generate Schedule',
    icon: <SparkIcon />,
    description: 'Build the master schedule for the workspace term',
  },
  {
    to: '/problems',
    label: 'Problem Reports',
    icon: <AlertTriangleIcon />,
    description: 'Conflicts, vacated slots and manual fixes',
  },
  { to: '/archives', label: 'Archives', icon: <ArchiveIcon />, description: 'Past terms and CSV exports' },
]

export function findNavItem(pathname: string): NavItem {
  return (
    NAV_ITEMS.filter((item) => item.to !== '/').find((item) => pathname.startsWith(item.to)) ?? NAV_ITEMS[0]
  )
}
