export interface FixSetupLink {
  /** In-app URL of the Configuration tab (and view) that fixes the problem. */
  to: string
  /** Link text, naming where it leads. */
  label: string
}

const FIX_BY_REASON: Record<string, FixSetupLink> = {
  'No Room Available': { to: '/configuration?tab=rooms', label: 'Fix in Rooms' },
  'No Qualified Teacher Available': { to: '/configuration?tab=faculties', label: 'Fix in Faculties' },
  'Faculty Departure': { to: '/configuration?tab=faculties', label: 'Fix in Faculties' },
  'Schedule Clash': { to: '/configuration?tab=courses', label: 'Fix in Courses & Blocks' },
  'No Curriculum': { to: '/configuration?tab=subjects&view=upload', label: 'Fix in Subjects' },
  'Subject Not Offered': { to: '/configuration?tab=subjects', label: 'Fix in Subjects' },
}

const FALLBACK: FixSetupLink = { to: '/configuration?tab=subjects', label: 'Fix in Subjects' }

/**
 * Where "Fix setup" should send the user for a problem, chosen by its reason.
 * Rooms and teachers go to their own tabs; curriculum and offering reasons go
 * to Subjects & Units (the curriculum upload for "No Curriculum"); clashes are
 * settled on the block's shift in Courses & Blocks. Unknown reasons fall back
 * to Subjects & Units, the tab this link always opened before.
 */
export function fixSetupLink(reason: string): FixSetupLink {
  return FIX_BY_REASON[reason] ?? FALLBACK
}
