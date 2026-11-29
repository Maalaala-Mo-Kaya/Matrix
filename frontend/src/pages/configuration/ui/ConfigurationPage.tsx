import type { ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import {
  BookIcon,
  BriefcaseIcon,
  BuildingIcon,
  CalendarIcon,
  ClockIcon,
  DoorIcon,
  KeyIcon,
  LayersIcon,
  NetworkIcon,
  UsersIcon,
} from '@/shared/ui'
import { LookupsProvider } from '../model/LookupsProvider'
import { BuildingsTab } from '../tabs/BuildingsTab'
import { CoursesTab } from '../tabs/courses/CoursesTab'
import { DepartmentsTab } from '../tabs/DepartmentsTab'
import { EmploymentTypesTab } from '../tabs/EmploymentTypesTab'
import { FacultiesTab } from '../tabs/faculties/FacultiesTab'
import { RoomsTab } from '../tabs/rooms/RoomsTab'
import { SecurityTab } from '../tabs/SecurityTab'
import { SubjectsTab } from '../tabs/subjects/SubjectsTab'
import { TermsTab } from '../tabs/terms/TermsTab'
import { TimeShiftsTab } from '../tabs/TimeShiftsTab'

interface TabDef {
  key: string
  label: string
  icon: ReactNode
  render: (view: string | null) => ReactNode
}

/** The nine tabs of flowchart 04, in its order, plus the recovery questions. */
const TABS: TabDef[] = [
  { key: 'terms', label: 'Semester / Terms', icon: <CalendarIcon width={16} height={16} />, render: (v) => <TermsTab view={v} /> },
  { key: 'buildings', label: 'Buildings', icon: <BuildingIcon width={16} height={16} />, render: () => <BuildingsTab /> },
  { key: 'time-shifts', label: 'Time Shifts', icon: <ClockIcon width={16} height={16} />, render: () => <TimeShiftsTab /> },
  { key: 'employment', label: 'Employment Type', icon: <BriefcaseIcon width={16} height={16} />, render: () => <EmploymentTypesTab /> },
  { key: 'departments', label: 'Department', icon: <NetworkIcon width={16} height={16} />, render: () => <DepartmentsTab /> },
  { key: 'courses', label: 'Courses & Blocks', icon: <LayersIcon width={16} height={16} />, render: (v) => <CoursesTab view={v} /> },
  { key: 'subjects', label: 'Subjects & Units', icon: <BookIcon width={16} height={16} />, render: (v) => <SubjectsTab view={v} /> },
  { key: 'faculties', label: 'Faculties', icon: <UsersIcon width={16} height={16} />, render: (v) => <FacultiesTab view={v} /> },
  { key: 'rooms', label: 'Rooms', icon: <DoorIcon width={16} height={16} />, render: (v) => <RoomsTab view={v} /> },
  { key: 'security', label: 'Security Questions', icon: <KeyIcon width={16} height={16} />, render: () => <SecurityTab /> },
]

/** Configuration menu (flowchart 04): one tab at a time, each saving immediately. */
export function ConfigurationPage() {
  const [params] = useSearchParams()
  const current = TABS.find((t) => t.key === params.get('tab')) ?? TABS[0]
  const view = params.get('view')

  return (
    <LookupsProvider>
      <div className="mx-auto max-w-7xl space-y-4 sm:space-y-6">
        <nav aria-label="Configuration tabs" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <ul className="flex min-w-max gap-1 rounded-2xl border border-line bg-surface p-1.5 shadow-card md:min-w-0 md:flex-wrap">
            {TABS.map((tab) => {
              const active = tab.key === current.key
              return (
                <li key={tab.key}>
                  <Link
                    to={`?tab=${tab.key}`}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex h-9 items-center gap-2 rounded-xl px-3 text-sm font-medium whitespace-nowrap transition ${
                      active ? 'bg-accent-solid text-accent-fg' : 'text-muted hover:bg-surface-2 hover:text-fg'
                    }`}
                  >
                    {tab.icon}
                    {tab.label}
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
        {/* key: switching tabs resets each tab's local state (search, open modals). */}
        <div key={`${current.key}:${view ?? ''}`}>{current.render(view)}</div>
      </div>
    </LookupsProvider>
  )
}
