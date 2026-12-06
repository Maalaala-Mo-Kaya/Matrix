import { useState, type ReactNode } from "react";
import { useReadOnlyScope } from "./ReadOnlyContext";
import { Skeleton } from "./Card";
import { IconButton } from "./IconButton";
import { ChevronLeftIcon, ChevronRightIcon } from "./icons";

const DEFAULT_PAGE_SIZE = 25;

export interface Column<T> {
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  className?: string;
  /** Hide on narrow screens (below md). */
  hideOnMobile?: boolean;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  loading?: boolean;
  /** Shown when there are no rows. */
  empty: ReactNode;
  /** Buttons at the end of each row. */
  actions?: (row: T) => ReactNode;
  /** Dims a row (for example an inactive record). */
  muted?: (row: T) => boolean;
  caption: string;
  /** Rows per page (default 25). 0 turns paging off. */
  pageSize?: number;
}

/** Responsive table: scrolls sideways on small screens, with a sticky header. */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading,
  empty,
  actions,
  muted,
  caption,
  pageSize = DEFAULT_PAGE_SIZE,
}: DataTableProps<T>) {
  const [page, setPage] = useState(1);
  const [seenCount, setSeenCount] = useState(rows.length);
  // A different row count means a search or filter changed the list: go back to page 1.
  if (seenCount !== rows.length) {
    setSeenCount(rows.length);
    setPage(1);
  }
  const paged = pageSize > 0 && rows.length > pageSize;
  const pageCount = paged ? Math.ceil(rows.length / pageSize) : 1;
  const current = Math.min(page, pageCount);
  const start = paged ? (current - 1) * pageSize : 0;
  const visible = paged ? rows.slice(start, start + pageSize) : rows;
  const hide = (c: Column<T>) => (c.hideOnMobile ? "hidden md:table-cell" : "");
  return (
    <div>
      <div className="relative overflow-x-auto border-y border-line">
        <table className="w-full min-w-[36rem] border-collapse text-left text-base">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 z-[1] border-b border-line bg-surface text-sm font-semibold text-muted">
            <tr>
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={`h-11 px-4 whitespace-nowrap ${hide(c)} ${c.className ?? ""}`}
                >
                  {c.header}
                </th>
              ))}
              {actions && (
                <th scope="col" className="h-11 px-4 text-right">
                  <span className="sr-only">Actions</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {loading && rows.length === 0
              ? Array.from({ length: 4 }, (_, i) => (
                  <tr key={i}>
                    <td
                      colSpan={columns.length + (actions ? 1 : 0)}
                      className="px-4 py-3"
                    >
                      <Skeleton className="h-6" />
                    </td>
                  </tr>
                ))
              : visible.map((row) => (
                  <tr
                    key={rowKey(row)}
                    className={`h-12 transition-colors duration-200 ease-out hover:bg-surface-2 ${muted?.(row) ? "text-muted" : ""}`}
                  >
                    {columns.map((c) => (
                      <td
                        key={c.key}
                        className={`px-4 py-1 align-middle ${hide(c)} ${c.className ?? ""}`}
                      >
                        {c.render(row)}
                      </td>
                    ))}
                    {actions && (
                      <td className="px-4 py-1 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {actions(row)}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
            {!loading && rows.length === 0 && (
              <tr>
                <td
                  colSpan={columns.length + (actions ? 1 : 0)}
                  className="px-4 py-10 text-center text-sm text-muted"
                >
                  {empty}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {paged && (
        <nav
          aria-label="Pagination"
          className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm text-muted"
        >
          <p aria-live="polite" className="flex flex-wrap gap-x-4">
            <span>
              Showing {start + 1}–{Math.min(start + pageSize, rows.length)} of{" "}
              {rows.length}
            </span>
            <span>
              Page {current} of {pageCount}
            </span>
          </p>
          <div className="flex items-center gap-2">
            <IconButton
              label="Previous page"
              size="sm"
              icon={<ChevronLeftIcon />}
              disabled={current <= 1}
              onClick={() => setPage(current - 1)}
            />
            <IconButton
              label="Next page"
              size="sm"
              icon={<ChevronRightIcon />}
              disabled={current >= pageCount}
              onClick={() => setPage(current + 1)}
            />
          </div>
        </nav>
      )}
    </div>
  );
}

const TONE = {
  default: "text-accent hover:bg-accent-soft",
  danger: "text-danger hover:bg-danger-soft",
  success: "text-ok hover:bg-ok-soft",
  muted: "text-muted hover:bg-surface-2 hover:text-fg",
};

/** Compact text button for table rows. */
export function RowButton({
  children,
  onClick,
  tone = "default",
  disabled,
  label,
  readsOnly,
}: {
  children: ReactNode;
  onClick: () => void;
  tone?: keyof typeof TONE;
  disabled?: boolean;
  /** Accessible name when the visible text is not enough, for example "Edit CS12A". */
  label?: string;
  /** This button only reads (for example Export), so a read-only role may still use it. */
  readsOnly?: boolean;
}) {
  const scopeReadOnly = useReadOnlyScope();
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || (scopeReadOnly && !readsOnly)}
      aria-label={label}
      className={`relative h-8 min-w-11 cursor-pointer rounded-lg px-2.5 text-sm after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-[''] font-semibold transition-colors duration-200 ease-out disabled:cursor-not-allowed disabled:opacity-40 ${TONE[tone]}`}
    >
      {children}
    </button>
  );
}
