import { useCallback, useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { countRequestList, fetchRequestListPage, LIST_PAGE_SIZE } from '../lib/firestore/requestList';

const STALE_MS = 60 * 1000;

/**
 * 25 requests per page from Firestore, cached per filter set and page.
 * Each cached page keeps its own cursor, so Next works after a remount and
 * Previous is served from the cache.
 */
export function usePagedRequests(filters, { enabled = true } = {}) {
  const queryClient = useQueryClient();
  const filterKey = useMemo(() => JSON.stringify(filters), [filters]);
  const [page, setPage] = useState(0);

  useEffect(() => {
    setPage(0);
  }, [filterKey]);

  const pageQuery = useQuery({
    queryKey: ['requestPage', filterKey, page],
    queryFn: async () => {
      if (page === 0) return fetchRequestListPage(filters, null);
      const previous = queryClient.getQueryData(['requestPage', filterKey, page - 1]);
      if (!previous?.cursor) throw Object.assign(new Error('Page cursor expired'), { code: 'cursor-expired' });
      return fetchRequestListPage(filters, previous.cursor);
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
    queryKey: ['requestCount', filterKey],
    queryFn: () => countRequestList(filters),
    enabled,
    staleTime: STALE_MS,
  });

  const data = pageQuery.data;
  const total = data?.source === 'browser' ? data.total : countQuery.data;
  const totalPages = total != null ? Math.max(1, Math.ceil(total / LIST_PAGE_SIZE)) : null;
  const hasNext = Boolean(data?.hasMore) && !pageQuery.isPlaceholderData;

  const next = useCallback(() => {
    if (hasNext) setPage((p) => p + 1);
  }, [hasNext]);
  const previous = useCallback(() => setPage((p) => Math.max(0, p - 1)), []);

  const refresh = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['requestPage'] });
    queryClient.invalidateQueries({ queryKey: ['requestCount'] });
    queryClient.invalidateQueries({ queryKey: ['appMetrics'] });
  }, [queryClient]);

  return {
    rows: data?.items || [],
    page,
    pageSize: LIST_PAGE_SIZE,
    total,
    totalPages,
    hasNext,
    hasPrevious: page > 0,
    next,
    previous,
    refresh,
    loading: pageQuery.isLoading,
    fetching: pageQuery.isFetching,
    error: pageQuery.error && pageQuery.error.code !== 'cursor-expired' ? pageQuery.error : null,
    source: data?.source,
  };
}
