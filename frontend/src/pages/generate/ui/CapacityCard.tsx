import { Link } from 'react-router'
import type { Capacity } from '@/shared/api'
import { AlertTriangleIcon, Section, buttonClassName } from '@/shared/ui'

const units = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)} ${n === 1 ? 'unit' : 'units'}`

/**
 * Capacity check (flowchart 18, D3.3a): a warning shown before Generate when the teachers cannot
 * cover every class or a block's hours are full. It never stops the run; the classes that do not
 * fit land in Problem Reports.
 */
export function CapacityCard({ capacity }: { capacity: Capacity }) {
  return (
    <Section aria-labelledby="capacity-title" className="border-warn/30 p-5 sm:p-6">
      <h2 id="capacity-title" className="flex items-center gap-2 text-lg font-bold text-fg">
        <AlertTriangleIcon width={18} height={18} className="shrink-0 text-warn" aria-hidden="true" />
        Capacity check
      </h2>
      <p className="mt-0.5 text-sm text-muted">Found before generating. Generating still works, but classes that do not fit will land in Problem Reports.</p>

      {capacity.shortUnits > 0 && (
        <div className="mt-4">
          <p className="text-base text-fg">
            <span className="font-semibold">Teachers are short by about {units(capacity.shortUnits)}.</span> The classes need up to {units(capacity.demandUnits)}; the teachers have{' '}
            {units(capacity.capacityUnits)} left and can cover {units(capacity.coverableUnits)} of them with the subjects they are qualified for.
          </p>
          {capacity.departments.length > 0 && (
            <ul className="mt-2 divide-y divide-line border-y border-line">
              {capacity.departments.map((d) => (
                <li key={d.department} className="flex items-center justify-between gap-3 py-2 text-base">
                  <span className="text-fg">{d.department}</span>
                  <span className="font-semibold text-fg tabular-nums">{units(d.units)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-sm text-muted">Shared classes may need less. Add teachers, or add subjects to the teachers who still have units.</p>
          <Link to="/configuration?tab=faculties" className={`${buttonClassName('secondary')} mt-3`}>
            Open Faculties
          </Link>
        </div>
      )}

      {capacity.noTeacher.length > 0 && (
        <div className="mt-4">
          <p className="text-base font-semibold text-fg">No teacher can teach these subjects</p>
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {capacity.noTeacher.map((s) => (
              <li key={s.code} className="flex items-center justify-between gap-3 py-2 text-base">
                <span className="min-w-0 text-fg">
                  {s.code} <span className="text-muted">{s.title}</span>
                </span>
                <span className="shrink-0 text-muted tabular-nums">{s.classes === 1 ? '1 class' : `${s.classes} classes`}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {capacity.blocks.length > 0 && (
        <div className="mt-4">
          <p className="text-base font-semibold text-fg">Blocks with little or no room in their hours</p>
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {capacity.blocks.map((b) => (
              <li key={b.block} className="flex items-center justify-between gap-3 py-2 text-base">
                <span className="text-fg">
                  {b.block} <span className="text-sm text-muted">{b.window}</span>
                </span>
                <span className="text-muted tabular-nums">
                  {b.classHours} of {b.windowHours} h a week · {b.level === 'over' ? 'over its hours' : 'almost full'}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-muted">Widen the block's shift or custom times in Courses &amp; Blocks, or its classes may not fit.</p>
        </div>
      )}
    </Section>
  )
}
