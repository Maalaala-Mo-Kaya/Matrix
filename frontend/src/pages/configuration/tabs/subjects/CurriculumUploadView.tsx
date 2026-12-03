import { CURRICULUM_COLUMNS_LIST } from '../../model/columns'
import { useLookups } from '../../model/lookupsContext'
import { useStaging } from '../../model/useStaging'
import { BulkUploadPanel } from '../../ui/BulkUploadPanel'
import { SelectInput, TextInput, useToast } from '@/shared/ui'

/**
 * Curriculum bulk upload (flowchart 14): one course per upload, an effective
 * school year, then a staging table where every flag is resolved by the user
 * before Confirm & Save. Prospectus images (OCR) come later; CSV works now.
 */
export function CurriculumUploadView() {
  const { data, reload } = useLookups()
  const toast = useToast()
  const staging = useStaging('curriculum', CURRICULUM_COLUMNS_LIST)
  const courseId = staging.meta.course_id ?? ''
  const year = staging.meta.effective_year ?? ''
  const program = data?.programs.find((p) => p.id === data.courses.find((c) => c.id === courseId)?.program_id)
  const yearValid = /^\d{4}$/.test(year)

  return (
    <BulkUploadPanel
      kind="curriculum"
      title="Bulk upload · Curriculum"
      back={{ to: '?tab=subjects', label: 'Subjects & Units' }}
      description="Upload a prospectus as CSV or Excel. Rows are flagged, never merged: duplicates, mismatched titles, empty or unreadable cells all wait for your decision."
      staging={staging}
      columns={[
        { key: 'year_level', label: 'Year', width: 'w-20' },
        { key: 'semester', label: 'Semester', width: 'w-36' },
        { key: 'code', label: 'Code', width: 'w-28' },
        { key: 'title', label: 'Descriptive title', width: 'min-w-56' },
        { key: 'lecture_units', label: 'Lec', width: 'w-20' },
        { key: 'lab_units', label: 'Lab', width: 'w-20' },
      ]}
      template={[
        [String(program?.min_year ?? 1), 'FIRST', 'IT101', 'Introduction to Computing', '3', '0'],
        [String(program?.min_year ?? 1), 'SECOND', 'IT102', 'Computer Programming 1', '2', '(1)'],
      ]}
      setupReady={Boolean(courseId) && yearValid}
      importBody={() => ({ course_id: courseId, effective_year: Number(year) })}
      onSaved={(s) => {
        reload()
        const n = (count: number | string, one: string, many: string) => `${count} ${Number(count) === 1 ? one : many}`
        toast.success(
          `Saved ${n(s.curriculum_rows, 'curriculum row', 'curriculum rows')} and ${n(s.new_subjects, 'new subject', 'new subjects')}${Number(s.skipped) > 0 ? ` (${n(s.skipped, 'existing row', 'existing rows')} skipped)` : ''}.`,
        )
      }}
      fileNote="Prospectus image upload (OCR) is planned; for now, save the prospectus table as CSV or Excel. Semester headings are matched with each semester type's other words."
      setup={
        <>
          <SelectInput
            label="Course"
            required
            value={courseId}
            onChange={(e) => staging.setMeta({ ...staging.meta, course_id: e.target.value })}
            placeholder="Choose the course of this prospectus"
            options={(data?.courses ?? []).filter((c) => c.is_active).map((c) => ({ value: c.id, label: `${c.code} · ${c.name}` }))}
            hint={program ? `${program.name}: year levels ${program.min_year}–${program.max_year}` : 'One prospectus covers one course.'}
          />
          <TextInput
            label="Effective school year (start)"
            required
            inputMode="numeric"
            maxLength={4}
            value={year}
            onChange={(e) => staging.setMeta({ ...staging.meta, effective_year: e.target.value.replace(/\D/g, '') })}
            placeholder="2024"
            error={year && !yearValid ? 'Enter a four-digit year.' : null}
            hint={yearValid ? `Rows go into the SY ${year}-${Number(year) + 1} curriculum version.` : 'For SY 2024-2025, enter 2024.'}
          />
        </>
      }
    />
  )
}
