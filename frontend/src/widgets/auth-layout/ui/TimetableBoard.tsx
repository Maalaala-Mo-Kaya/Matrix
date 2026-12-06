const COLS = 6
const ROWS = 12
const CELL_W = 100
const CELL_H = 40

const BLUE = 'var(--board-blue)'
const SOFT = 'var(--board-soft)'
const RED = 'var(--brand-red)'

// [column, row, rows tall, fill]. The two middle columns stay clear in the upper rows so text keeps its calm.
const BLOCKS: [number, number, number, string][] = [
  [0, 1, 2, BLUE],
  [0, 5, 3, SOFT],
  [0, 9, 2, BLUE],
  [1, 0, 2, SOFT],
  [1, 3, 2, BLUE],
  [1, 7, 2, SOFT],
  [2, 10, 2, BLUE],
  [3, 10, 1, SOFT],
  [4, 1, 3, BLUE],
  [4, 6, 2, RED],
  [4, 9, 2, SOFT],
  [5, 0, 2, SOFT],
  [5, 4, 3, BLUE],
  [5, 9, 3, SOFT],
]

/** Decorative timetable: a hairline grid of 6 days by 12 periods with class blocks that fade in once. */
export function TimetableBoard() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox={`0 0 ${COLS * CELL_W} ${ROWS * CELL_H}`}
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      {Array.from({ length: COLS + 1 }, (_, i) => (
        <line key={`v${i}`} x1={i * CELL_W} y1={0} x2={i * CELL_W} y2={ROWS * CELL_H} stroke="var(--ink-2)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
      ))}
      {Array.from({ length: ROWS + 1 }, (_, i) => (
        <line key={`h${i}`} x1={0} y1={i * CELL_H} x2={COLS * CELL_W} y2={i * CELL_H} stroke="var(--ink-2)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
      ))}
      {BLOCKS.map(([col, row, span, fill], i) => (
        <rect
          key={i}
          className="board-block"
          style={{ '--i': i } as React.CSSProperties}
          x={col * CELL_W + 4}
          y={row * CELL_H + 3}
          width={CELL_W - 8}
          height={span * CELL_H - 6}
          rx={4}
          fill={fill}
        />
      ))}
    </svg>
  )
}
