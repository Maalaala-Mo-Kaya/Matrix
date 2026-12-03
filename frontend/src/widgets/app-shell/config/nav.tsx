export interface NavItem {
  to: string
  label: string
  /** Default page description, shown under the title by the shell's PageHeader. */
  description: string
  /**
   * True once the page renders its own PageHeader. The shell then skips its
   * default header for that route, so there is exactly one h1.
   */
  ownsHeader?: boolean
  /** Permission code the role needs to see this item; every role sees items without one. */
  permission?: string
}

/** The Hub's navigation (flowchart 01 and 03): every part opens from here. */
export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', description: 'Overview of the workspace term', ownsHeader: true },
  {
    to: '/configuration',
    label: 'Configuration',
    permission: 'config.view',
    description: 'Terms, buildings, courses, subjects, faculties and rooms',
    ownsHeader: true,
  },
  {
    to: '/generate',
    label: 'Generate Schedule',
    permission: 'schedule.generate',
    description: 'Build the master schedule for the workspace term',
    ownsHeader: true,
  },
  {
    to: '/problems',
    label: 'Problem Reports',
    description: 'Conflicts, vacated slots and manual fixes',
    ownsHeader: true,
  },
  { to: '/archives', label: 'Archives', description: 'Past terms and CSV exports', ownsHeader: true },
]

export function findNavItem(pathname: string): NavItem {
  return (
    NAV_ITEMS.filter((item) => item.to !== '/').find((item) => pathname.startsWith(item.to)) ?? NAV_ITEMS[0]
  )
}
