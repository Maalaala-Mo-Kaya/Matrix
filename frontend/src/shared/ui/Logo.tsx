const CELLS = [0, 1, 2]

interface LogoProps {
  className?: string
  /** Small caption under the name, for example the school. */
  caption?: string
}

/**
 * Sched Matrix brand: a 3x3 schedule matrix on a royal-blue tile, with the
 * centre cell in the brand red (the client's ACLC colours), plus the name.
 */
export function Logo({ className = '', caption }: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true" focusable="false" className="shrink-0">
        <rect width="36" height="36" rx="10" fill="var(--accent-solid)" />
        {CELLS.flatMap((row) =>
          CELLS.map((col) => {
            const centre = row === 1 && col === 1
            return (
              <rect
                key={`${row}-${col}`}
                x={7.5 + col * 7.5}
                y={7.5 + row * 7.5}
                width="6"
                height="6"
                rx="1.6"
                fill={centre ? 'var(--brand-red)' : '#ffffff'}
                opacity={centre || row === col || row + col === 2 ? 1 : 0.55}
              />
            )
          }),
        )}
      </svg>
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="text-lg font-bold tracking-tight text-fg">Sched Matrix</span>
        {caption && <span className="truncate text-[11px] font-medium tracking-wide text-muted uppercase">{caption}</span>}
      </span>
    </span>
  )
}
