import { useCallback, useEffect, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { PAGE_SIZE } from '../lib/firestore/paging';

const STALE_MS = 60 * 1000;

/**
 * Firestore cursor paging cached by TanStack Query. Each cached page keeps its
 * own cursor, so Next works after a remount and Previous is served from the cache.
 *
 * `fetchPage(cursor)` returns `{ items, cursor, hasMore, source, total? }`; the
 * first page gets `cursor = null`. `total` on a page wins over `fetchCount`.
 */
export function useCursorPages({ pageKey, countKey, fetchPage, fetchCount, enabled = true, pageSize = PAGE_SIZE }) {
  const queryClient = useQueryClient();
  const resetKey = JSON.stringify(pageKey);
  const [page, setPage] = useState(0);

  useEffect(() => {
    setPage(0);
  }, [resetKey]);

  const pageQuery = useQuery({
    queryKey: [...pageKey, page],
    queryFn: async () => {
      if (page === 0) return fetchPage(null);
      const previous = queryClient.getQueryData([...pageKey, page - 1]);
      if (previous?.cursor == null) throw Object.assign(new Error('Page cursor expired'), { code: 'cursor-expired' });
      return fetchPage(previous.cursor);
    },
    enabled,
    placeholderData: keepPreviousData,
    staleTime: STALE_MS,
    gcTime: 10 * 60 * 1000,
    retry: (count, err) => err?.code !== 'cursor-expired' && count < 2,
  });

  useEffect(() => {
    if (pageQuery.error?.code === 'cursor-expired') setPage(0);
  }, [pageQuery.error]);

  const countQuery = useQuery({
    queryKey: countKey || ['noCount'],
    queryFn: fetchCount || (async () => null),
    enabled: enabled && Boolean(countKey && fetchCount),
    staleTime: STALE_MS,
  });

  const data = pageQuery.data;
  const total = data?.total ?? countQuery.data ?? null;
  const totalPages = total != null ? Math.max(1, Math.ceil(total / pageSize)) : null;
  const hasNext = Boolean(data?.hasMore) && !pageQuery.isPlaceholderData;

  const next = useCallback(() => {
    if (hasNext) setPage((p) => p + 1);
  }, [hasNext]);
  const previous = useCallback(() => setPage((p) => Math.max(0, p - 1)), []);

  return {
    rows: data?.items || [],
    page,
    pageSize,
    total,
    totalPages,
    hasNext,
    hasPrevious: page > 0,
    next,
    previous,
    loading: pageQuery.isLoading,
    fetching: pageQuery.isFetching,
    error: pageQuery.error && pageQuery.error.code !== 'cursor-expired' ? pageQuery.error : null,
    source: data?.source,
  };
}
