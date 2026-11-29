import { Link } from 'react-router'
import type { DashboardSummary } from '@/shared/api'
import { Card, CardHeader } from '@/shared/ui'

const PROGRAM_TONE: Record<string, string> = {
  College: 'bg-accent-solid',
  SHS: 'bg-[color-mix(in_srgb,var(--accent-solid)_60%,var(--surface))]',
  TESDA: 'bg-brand-red',
}

/** "Blocks (per course)", the eighth KPI of flowchart 03, as a bar chart. */
export function BlocksPerCourseCard({ summary }: { summary: DashboardSummary | null }) {
  const rows = summary?.blocksPerCourse ?? []
  const max = Math.max(1, ...rows.map((r) => r.count))
  const programs = [...new Set(rows.map((r) => r.programName))]

  return (
    <Card aria-labelledby="bpc-title" className="flex h-full flex-col p-5 sm:p-6">
      <CardHeader
        titleId="bpc-title"
        title="Blocks per course"
        description="Sections set up for each course"
        action={
          <Link to="/configuration?tab=courses" className="text-sm font-medium text-accent hover:underline">
            Manage
          </Link>
        }
      />

      {!summary ? (
        <div className="mt-6 flex h-52 items-end gap-3">
          {[60, 85, 40, 70, 30, 55].map((height) => (
            <div
              key={height}
              aria-hidden="true"
              className="flex-1 animate-pulse rounded-t-lg bg-line/70"
              style={{ height: `${height}%` }}
            />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p className="mt-6 rounded-xl bg-surface-2 p-6 text-center text-sm text-muted">No courses yet.</p>
      ) : (
        <>
          <figure className="mt-6 flex flex-1 flex-col">
            <div className="flex h-52 items-end gap-2 sm:gap-4 lg:h-auto lg:min-h-52 lg:flex-1" role="list" aria-label="Blocks per course">
              {rows.map((row) => (
                <div
                  key={row.courseId}
                  role="listitem"
                  aria-label={`${row.code}: ${row.count} ${row.count === 1 ? 'block' : 'blocks'}`}
                  className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2"
                >
                  <span className="text-xs font-semibold text-fg tabular-nums">{row.count}</span>
                  <div className="flex w-full max-w-12 flex-1 items-end rounded-t-lg bg-surface-2">
                    <div
                      title={`${row.name} · ${row.programName}`}
                      className={`w-full rounded-t-lg transition-[height] duration-500 ${PROGRAM_TONE[row.programName] ?? 'bg-accent-solid'}`}
                      style={{ height: `${Math.max(4, (row.count / max) * 100)}%` }}
                    />
                  </div>
                  <span className="w-full truncate text-center text-xs font-medium text-muted">{row.code}</span>
                </div>
              ))}
            </div>
            <figcaption className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
              {programs.map((p) => (
                <span key={p} className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-sm ${PROGRAM_TONE[p] ?? 'bg-accent-solid'}`} />
                  {p}
                </span>
              ))}
            </figcaption>
          </figure>
        </>
      )}
    </Card>
  )
}
