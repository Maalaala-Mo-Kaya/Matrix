import { PriorityRulesView } from './PriorityRulesView'
import { RoomsView } from './RoomsView'

/** Rooms tab (flowchart 17) with Room Priority Rules (17A). */
export function RoomsTab({ view }: { view: string | null }) {
  return view === 'priority' ? <PriorityRulesView /> : <RoomsView />
}
