import { useCallback, useEffect, useMemo, useState } from 'react';
import { PAGE_SIZE } from '../lib/firestore/paging';

/**
 * 25-per-page view over rows already in memory (a cached collection or a
 * summary document), so paging costs no extra reads. Returns to page one when
 * `resetKey` changes.
 */
export function useLocalPages(allRows, resetKey = '', pageSize = PAGE_SIZE) {
  const [page, setPage] = useState(0);
  const total = allRows.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  useEffect(() => {
    setPage(0);
  }, [resetKey]);

  useEffect(() => {
    if (page > totalPages - 1) setPage(totalPages - 1);
  }, [page, totalPages]);

  const rows = useMemo(() => allRows.slice(page * pageSize, (page + 1) * pageSize), [allRows, page, pageSize]);
  const next = useCallback(() => setPage((p) => Math.min(p + 1, totalPages - 1)), [totalPages]);
  const previous = useCallback(() => setPage((p) => Math.max(0, p - 1)), []);

  return {
    rows,
    page,
    pageSize,
    total,
    totalPages,
    hasNext: page < totalPages - 1,
    hasPrevious: page > 0,
    next,
    previous,
    fetching: false,
  };
}
