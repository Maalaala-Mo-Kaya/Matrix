import { useState } from 'react'
import { configApi, type ProspectusReading } from '@/shared/api'
import { CURRICULUM_COLUMNS_LIST } from '../../model/columns'
import { useLookups } from '../../model/lookupsContext'
import { useStaging } from '../../model/useStaging'
import { BulkUploadPanel } from '../../ui/BulkUploadPanel'
import { SelectInput, TextInput, useToast } from '@/shared/ui'

/**
 * Curriculum bulk upload (flowchart 14): one course per upload, an effective
 * school year, then a staging table where every flag is resolved by the user
 * before Confirm & Save. The rows come from a CSV/Excel file or a prospectus photo
 * that the server reads (OCR); both go through the same check.
 */
export function CurriculumUploadView() {
  const { data, reload } = useLookups()
  const toast = useToast()
  const staging = useStaging('curriculum', CURRICULUM_COLUMNS_LIST)
  const courseId = staging.meta.course_id ?? ''
  const year = staging.meta.effective_year ?? ''
  const program = data?.programs.find((p) => p.id === data.courses.find((c) => c.id === courseId)?.program_id)
  const yearValid = /^\d{4}$/.test(year)
  const course = data?.courses.find((c) => c.id === courseId)
  const [photo, setPhoto] = useState<(ProspectusReading['header'] & { seconds: number; rows: number }) | null>(null)

  async function readPhoto(file: File, signal: AbortSignal) {
    const result = await configApi.readProspectus(courseId, file, signal)
    staging.loadRows(result.rows)
    setPhoto({ ...result.header, seconds: result.seconds, rows: result.rows.length })
  }

  const photoYear = photo?.effective_year
  const notice = photo && staging.inputs.length > 0 && (
    <div className="mb-4 grid gap-2">
      <p role="status" className="rounded-lg bg-accent-soft px-4 py-3 text-sm text-fg">
        Read {photo.rows} rows from the photo in {photo.seconds} s. Check each row against the prospectus: faded print can turn a 6 into a 5, and
        rows with no units printed (such as LLP) are left out.
      </p>
      {photo.course_matches === false && (
        <p role="alert" className="rounded-lg bg-warn-soft px-4 py-3 text-sm text-fg">
          The prospectus title reads “{photo.course_text}”, which does not look like {course ? course.name : 'the chosen course'}. Check that you chose
          the right course before saving.
        </p>
      )}
      {photoYear != null && yearValid && photoYear !== Number(year) && (
        <p role="alert" className="rounded-lg bg-warn-soft px-4 py-3 text-sm text-fg">
          The prospectus says SY {photoYear}-{photoYear + 1}, but these rows go into SY {year}-{Number(year) + 1}. Change the effective school year
          if that is not intended.
        </p>
      )}
    </div>
  )

  return (
    <BulkUploadPanel
      kind="curriculum"
      title="Bulk upload · Curriculum"
      back={{ to: '?tab=subjects', label: 'Subjects & Units' }}
      description="Upload a prospectus as CSV or Excel, or read a photo of it. Rows are flagged, never merged: duplicates, mismatched titles, empty or unreadable cells all wait for your decision."
      staging={staging}
      columns={[
        { key: 'year_level', label: 'Year', width: 'min-w-16' },
        { key: 'semester', label: 'Semester', width: 'min-w-32' },
        { key: 'code', label: 'Code', width: 'min-w-32' },
        { key: 'title', label: 'Descriptive title', width: 'min-w-56' },
        { key: 'lecture_units', label: 'Lec', width: 'min-w-16' },
        { key: 'lab_units', label: 'Lab', width: 'min-w-16' },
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
      fileNote="A photo works best taken straight on, in good light, with the whole page in view (JPG or PNG). In a spreadsheet, semester headings are matched with each semester type's other words."
      photo={{ label: 'Read a photo', read: readPhoto }}
      notice={notice}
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
