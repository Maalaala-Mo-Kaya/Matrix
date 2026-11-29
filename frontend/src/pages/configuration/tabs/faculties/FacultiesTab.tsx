import { FacultiesView } from './FacultiesView'
import { FacultyUploadView } from './FacultyUploadView'

/** Faculties tab (flowchart 15) with its bulk upload (15A); Faculty Departure (16) opens from Deactivate. */
export function FacultiesTab({ view }: { view: string | null }) {
  return view === 'upload' ? <FacultyUploadView /> : <FacultiesView />
}
