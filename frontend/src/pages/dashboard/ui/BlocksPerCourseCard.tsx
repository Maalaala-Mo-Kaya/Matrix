import { Link } from 'react-router'
import type { DashboardSummary } from '@/shared/api'
import { Section, SectionHeader } from '@/shared/ui'

const PROGRAM_TONE: Record<string, string> = {
  College: 'bg-accent',
  SHS: 'bg-[color-mix(in_srgb,var(--accent)_60%,var(--surface))]',
  TESDA: 'bg-brand-red',
}

/** "Blocks (per course)", the eighth KPI of flowchart 03, as horizontal bars that never overflow. */
export function BlocksPerCourseCard({ summary }: { summary: DashboardSummary | null }) {
  const rows = summary?.blocksPerCourse ?? []
  const max = Math.max(1, ...rows.map((r) => r.count))
  const programs = [...new Set(rows.map((r) => r.programName))]

  return (
    <Section aria-labelledby="bpc-title" className="p-5 sm:p-6">
      <SectionHeader
        titleId="bpc-title"
        title="Blocks per course"
        description="Sections set up for each course"
        action={
          <Link to="/configuration?tab=courses" className="inline-flex min-h-11 items-center text-sm font-medium text-accent hover:underline">
            Manage
          </Link>
        }
      />

      {!summary ? (
        <div className="mt-5 space-y-3" aria-hidden="true">
          {[60, 85, 40, 70, 30].map((width) => (
            <div key={width} className="h-5 animate-pulse rounded bg-line/70" style={{ width: `${width}%` }} />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p className="mt-5 text-sm text-muted">No courses yet.</p>
      ) : (
        <figure className="mt-5">
          <ul className="space-y-2.5" aria-label="Blocks per course">
            {rows.map((row) => (
              <li
                key={row.courseId}
                aria-label={`${row.code}: ${row.count} ${row.count === 1 ? 'block' : 'blocks'}`}
                title={`${row.name} · ${row.programName}`}
                className="grid grid-cols-[5.5rem_minmax(0,1fr)_2rem] items-center gap-3"
              >
                <span className="truncate text-sm font-medium text-muted">{row.code}</span>
                <span className="h-3 rounded-sm bg-surface-2">
                  <span
                    className={`block h-full rounded-sm ${PROGRAM_TONE[row.programName] ?? 'bg-accent'}`}
                    style={{ width: `${Math.max(2, (row.count / max) * 100)}%` }}
                  />
                </span>
                <span className="text-right text-sm font-semibold text-fg tabular-nums">{row.count}</span>
              </li>
            ))}
          </ul>
          <figcaption className="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-3 text-sm text-muted">
            {programs.map((p) => (
              <span key={p} className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-sm ${PROGRAM_TONE[p] ?? 'bg-accent'}`} />
                {p}
              </span>
            ))}
          </figcaption>
        </figure>
      )}
    </Section>
  )
}
