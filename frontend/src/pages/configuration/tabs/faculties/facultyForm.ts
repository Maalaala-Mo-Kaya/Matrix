import type { FacultyRow, TimeWindow } from '@/shared/api'

export interface FacultyForm {
  name: string
  department_id: string
  employment_type_id: string
  all_levels: boolean
  levels_taught: string[]
  can_teach_all: boolean
  subject_ids: string[]
  time_windows: TimeWindow[]
}

export const emptyFacultyForm = (): FacultyForm => ({
  name: '',
  department_id: '',
  employment_type_id: '',
  all_levels: true,
  levels_taught: [],
  can_teach_all: false,
  subject_ids: [],
  time_windows: [],
})

export const facultyToForm = (r: FacultyRow): FacultyForm => ({
  name: r.name,
  department_id: r.department_id ?? '',
  employment_type_id: r.employment_type_id ?? '',
  all_levels: r.levels_taught.includes('all'),
  levels_taught: r.levels_taught.filter((l) => l !== 'all'),
  can_teach_all: r.can_teach_all,
  subject_ids: r.subject_ids,
  time_windows: r.time_windows,
})

export const facultyToBody = (f: FacultyForm) => ({
  name: f.name,
  department_id: f.department_id,
  employment_type_id: f.employment_type_id,
  levels_taught: f.all_levels ? ['all'] : f.levels_taught,
  can_teach_all: f.can_teach_all,
  subject_ids: f.subject_ids,
  time_windows: f.time_windows,
})
