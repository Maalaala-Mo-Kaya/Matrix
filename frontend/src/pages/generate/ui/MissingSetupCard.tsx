import { Link, useNavigate } from 'react-router'
import type { SetupCheck } from '@/shared/api'
import { configLinkForCheck } from '@/shared/config'
import { AlertTriangleIcon, Button, Card, ChevronRightIcon } from '@/shared/ui'

/**
 * E3.1 (flowchart 18): generation halted because setup data is missing. Each
 * item links to the tab that fixes it; "Complete the setup now?" opens the
 * first one, "Not now" leaves the generation stopped.
 */
export function MissingSetupCard({ missing, onDismiss }: { missing: SetupCheck[]; onDismiss: () => void }) {
  const navigate = useNavigate()
  return (
    <Card role="alert" aria-labelledby="missing-setup-title" className="border-danger/30 p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-red-soft text-danger">
          <AlertTriangleIcon width={20} height={20} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="missing-setup-title" className="text-base font-semibold text-fg">
            Generation halted: setup data is missing (E3.1)
          </h2>
          <p className="mt-0.5 text-sm text-muted">Nothing was changed. Complete these items in Configuration, then generate again.</p>
          <ul className="mt-4 divide-y divide-line rounded-xl border border-line">
            {missing.map((item) => (
              <li key={item.key}>
                <Link
                  to={configLinkForCheck(item.key)}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-sm transition hover:bg-surface-2"
                >
                  <span className="min-w-0">
                    <span className="block font-semibold text-fg">{item.label}</span>
                    <span className="block text-muted">{item.detail}</span>
                  </span>
                  <ChevronRightIcon width={16} height={16} className="shrink-0 text-muted" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm font-semibold text-fg">Complete the setup now?</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button className="h-10" onClick={() => navigate(configLinkForCheck(missing[0].key))}>
              Yes, open {missing[0].label}
            </Button>
            <Button variant="ghost" onClick={onDismiss}>
              Not now
            </Button>
          </div>
        </div>
      </div>
    </Card>
  )
}
