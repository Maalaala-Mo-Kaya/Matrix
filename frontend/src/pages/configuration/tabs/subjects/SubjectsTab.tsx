import { CurriculumUploadView } from './CurriculumUploadView'
import { SubjectsView } from './SubjectsView'

/** Subjects & Units tab (flowchart 13) with its bulk upload (flowchart 14). */
export function SubjectsTab({ view }: { view: string | null }) {
  return view === 'upload' ? <CurriculumUploadView /> : <SubjectsView />
}
