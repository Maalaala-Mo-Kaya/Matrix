import { SemesterTypesView } from './SemesterTypesView'
import { TermsView } from './TermsView'
import { TesdaBatchesView } from './TesdaBatchesView'

/** Semester / Terms tab with its two sub-pages (05A Semester Types, 07 TESDA Batches). */
export function TermsTab({ view }: { view: string | null }) {
  if (view === 'semester-types') return <SemesterTypesView />
  if (view === 'tesda') return <TesdaBatchesView />
  return <TermsView />
}
