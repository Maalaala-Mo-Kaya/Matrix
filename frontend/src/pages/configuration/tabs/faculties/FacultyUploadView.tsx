import { useToast } from '@/shared/ui'
import { FACULTY_COLUMNS_LIST } from '../../model/columns'
import { useLookups } from '../../model/lookupsContext'
import { useStaging } from '../../model/useStaging'
import { BulkUploadPanel } from '../../ui/BulkUploadPanel'

/**
 * Faculty bulk upload (flowchart 15A). Missing is not wrong: a teacher without
 * a department or employment type saves as Incomplete. A name that matches
 * nothing must be fixed. Two people may share a name, so a duplicate can be
 * kept as a new teacher after review.
 */
export function FacultyUploadView() {
  const { data, reload } = useLookups()
  const toast = useToast()
  const staging = useStaging('faculty', FACULTY_COLUMNS_LIST)
  const dept = data?.departments[0]?.name ?? 'College of Computer Studies'
  const emp = data?.employment_types[0]?.name ?? 'Regular / Full-Time'

  return (
    <BulkUploadPanel
      kind="faculty"
      title="Bulk upload · Faculties"
      back={{ to: '?tab=faculties', label: 'Faculties' }}
      description="Upload a teacher list as CSV or Excel. Departments, employment types and subjects are matched by name or code, ignoring spaces and letter case."
      staging={staging}
      columns={[
        { key: 'name', label: 'Name', width: 'min-w-44' },
        { key: 'department', label: 'Department', width: 'min-w-44' },
        { key: 'employment_type', label: 'Employment type', width: 'min-w-40' },
        { key: 'levels', label: 'Levels', width: 'min-w-32' },
        { key: 'subjects', label: 'Subjects', width: 'min-w-40' },
        { key: 'windows', label: 'Time windows', width: 'min-w-48' },
      ]}
      template={[
        ['Juan Dela Cruz', dept, emp, 'All', 'IT101; IT102', 'Mon 08:00-12:00; Wed 08:00-12:00'],
        ['Ana Reyes', '', '', 'SHS, College', 'All', ''],
      ]}
      setupReady
      importBody={() => ({})}
      onSaved={(s) => {
        reload()
        toast.success(`Saved ${s.teachers} teachers${Number(s.incomplete) > 0 ? `; ${s.incomplete} are Incomplete and need a department and employment type` : ''}.`)
      }}
      fileNote="Levels: All, or program names (SHS, College, TESDA). Subjects: codes or titles separated by semicolons, or All. Windows: Mon 08:00-12:00, separated by semicolons."
    />
  )
}
