import { BlocksView } from './BlocksView'
import { CoursesView } from './CoursesView'

/** Courses & Blocks tab: Courses (flowchart 11) and Blocks (flowchart 12). */
export function CoursesTab({ view }: { view: string | null }) {
  return view === 'blocks' ? <BlocksView /> : <CoursesView />
}
