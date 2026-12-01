import { Link, useNavigate } from 'react-router'
import type { SetupCheck } from '@/shared/api'
import { configLinkForCheck } from '@/shared/config'
import { AlertTriangleIcon, Button, ChevronRightIcon, Section } from '@/shared/ui'

/**
 * E3.1 (flowchart 18): generation halted because setup data is missing. Each
 * item links to the tab that fixes it; "Complete the setup now?" opens the
 * first one, "Not now" leaves the generation stopped.
 */
export function MissingSetupCard({ missing, onDismiss }: { missing: SetupCheck[]; onDismiss: () => void }) {
  const navigate = useNavigate()
  return (
    <Section role="alert" aria-labelledby="missing-setup-title" className="border-danger/30 p-5 sm:p-6">
      <h2 id="missing-setup-title" className="flex items-center gap-2 text-lg font-bold text-fg">
        <AlertTriangleIcon width={18} height={18} className="shrink-0 text-danger" aria-hidden="true" />
        Generation halted: setup data is missing
      </h2>
      <p className="mt-0.5 text-sm text-muted">Nothing was changed. Complete these items in Configuration, then generate again.</p>
      <ul className="mt-4 divide-y divide-line border-y border-line">
        {missing.map((item) => (
          <li key={item.key}>
            <Link
              to={configLinkForCheck(item.key)}
              className="flex items-center justify-between gap-3 py-3 text-base transition-colors duration-200 hover:bg-surface-2"
            >
              <span className="min-w-0">
                <span className="block font-semibold text-fg">{item.label}</span>
                <span className="block text-sm text-muted">{item.detail}</span>
              </span>
              <ChevronRightIcon width={16} height={16} className="shrink-0 text-muted" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-base font-semibold text-fg">Complete the setup now?</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button size="md" onClick={() => navigate(configLinkForCheck(missing[0].key))}>
          Yes, open {missing[0].label}
        </Button>
        <Button variant="secondary" onClick={onDismiss}>
          Not now
        </Button>
      </div>
    </Section>
  )
}
