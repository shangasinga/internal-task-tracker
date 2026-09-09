export default function TablePagination({
  pageIndex,
  totalPages,
  pageSize,
  totalItems,
  currentCount,
  onPrev,
  onNext,
  isLoading,
  itemLabel = 'items',
}) {
  const start = totalItems === 0 ? 0 : pageIndex * pageSize + 1;
  const end = Math.min(pageIndex * pageSize + currentCount, totalItems);

  return (
    <div className="table-pagination">
      <p className="text-sm text-slate-500">
        {totalItems === 0
          ? `No ${itemLabel}`
          : `Showing ${start}–${end} of ${totalItems} ${itemLabel}`}
      </p>
      <div className="flex items-center gap-2">
        <button type="button" onClick={onPrev} disabled={pageIndex === 0 || isLoading} className="btn-secondary py-2 px-3 text-xs disabled:opacity-40">
          Previous
        </button>
        <span className="text-xs text-slate-500 px-2">
          Page {totalPages === 0 ? 0 : pageIndex + 1} of {totalPages || 1}
        </span>
        <button type="button" onClick={onNext} disabled={pageIndex >= totalPages - 1 || isLoading} className="btn-secondary py-2 px-3 text-xs disabled:opacity-40">
          Next
        </button>
      </div>
    </div>
  );
}
