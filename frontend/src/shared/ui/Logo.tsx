const CELLS = [0, 1, 2]

/** Sched Matrix brand: a 3x3 matrix glyph in the accent color plus the product name. */
export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 text-accent ${className}`}>
      <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
        {CELLS.flatMap((row) =>
          CELLS.map((col) => (
            <rect
              key={`${row}-${col}`}
              x={3 + col * 9.5}
              y={3 + row * 9.5}
              width="7.5"
              height="7.5"
              rx="2"
              fill="currentColor"
              opacity={row === col ? 1 : 0.45}
            />
          )),
        )}
      </svg>
      <span className="text-xl font-semibold tracking-tight text-fg">Sched Matrix</span>
    </span>
  )
}
