import type { ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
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
  PageHeader,
  SelectInput,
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
  { key: 'employment', label: 'Employment Types', icon: <BriefcaseIcon width={16} height={16} />, render: () => <EmploymentTypesTab /> },
  { key: 'departments', label: 'Departments', icon: <NetworkIcon width={16} height={16} />, render: () => <DepartmentsTab /> },
  { key: 'courses', label: 'Courses & Blocks', icon: <LayersIcon width={16} height={16} />, render: (v) => <CoursesTab view={v} /> },
  { key: 'subjects', label: 'Subjects & Units', icon: <BookIcon width={16} height={16} />, render: (v) => <SubjectsTab view={v} /> },
  { key: 'faculties', label: 'Faculties', icon: <UsersIcon width={16} height={16} />, render: (v) => <FacultiesTab view={v} /> },
  { key: 'rooms', label: 'Rooms', icon: <DoorIcon width={16} height={16} />, render: (v) => <RoomsTab view={v} /> },
  { key: 'security', label: 'Password & Security', icon: <KeyIcon width={16} height={16} />, render: () => <SecurityTab /> },
]

/** Configuration menu (flowchart 04): one tab at a time, each saving immediately. */
export function ConfigurationPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const current = TABS.find((t) => t.key === params.get('tab')) ?? TABS[0]
  const view = params.get('view')

  return (
    <LookupsProvider>
      <div className="mx-auto max-w-7xl">
        <PageHeader title="Configuration" description="Terms, buildings, courses, subjects, faculties and rooms" />
        <div className="grid gap-6 lg:grid-cols-[14rem_minmax(0,1fr)] lg:items-start">
          <nav aria-label="Configuration tabs">
            <div className="lg:hidden">
              <SelectInput
                label="Section"
                value={current.key}
                onChange={(e) => navigate(`?tab=${e.target.value}`)}
                options={TABS.map((t) => ({ value: t.key, label: t.label }))}
              />
            </div>
            <ul className="hidden flex-col gap-0.5 lg:flex">
              {TABS.map((tab) => {
                const active = tab.key === current.key
                return (
                  <li key={tab.key}>
                    <Link
                      to={`?tab=${tab.key}`}
                      aria-current={active ? 'page' : undefined}
                      className={`flex h-10 items-center gap-2.5 rounded-lg px-3 text-base font-medium transition-colors duration-200 ease-out ${
                        active ? 'bg-accent-soft font-semibold text-accent' : 'text-muted hover:bg-surface-2 hover:text-fg'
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
          <div key={`${current.key}:${view ?? ''}`} className="min-w-0">
            {current.render(view)}
          </div>
        </div>
      </div>
    </LookupsProvider>
  )
}
