/** Footer for any paged table; takes the object returned by useCursorPages or useLocalPages. */
export default function TablePagination({ pager, noun = 'rows', className = '' }) {
  const { page, pageSize, rows, total, totalPages, hasNext, hasPrevious, next, previous, fetching } = pager;
  const first = rows.length ? page * pageSize + 1 : 0;
  const last = page * pageSize + rows.length;
  return (
    <div className={`table-pagination ${className}`}>
      <p className="text-sm text-slate-500">
        {rows.length ? `Showing ${first}–${last}` : `No ${noun}`}
        {rows.length && total != null ? ` of ${total}` : ''}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={previous}
          disabled={!hasPrevious || fetching}
          className="btn-secondary py-1.5 px-3 text-xs disabled:opacity-40"
        >
          Previous
        </button>
        <span className="text-xs font-medium text-slate-600 tabular-nums" aria-live="polite">
          Page {page + 1}
          {totalPages ? ` of ${totalPages}` : ''}
        </span>
        <button
          type="button"
          onClick={next}
          disabled={!hasNext || fetching}
          className="btn-secondary py-1.5 px-3 text-xs disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </div>
  );
}
