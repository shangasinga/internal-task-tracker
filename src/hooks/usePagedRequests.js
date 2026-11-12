import { useCallback, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { countRequestList, fetchRequestListPage } from '../lib/firestore/requestList';
import { useCursorPages } from './useCursorPages';

/** 25 requests per page from Firestore, cached per filter set and page. */
export function usePagedRequests(filters, { enabled = true } = {}) {
  const queryClient = useQueryClient();
  const filterKey = useMemo(() => JSON.stringify(filters), [filters]);

  const pager = useCursorPages({
    pageKey: ['requestPage', filterKey],
    countKey: ['requestCount', filterKey],
    fetchPage: (cursor) => fetchRequestListPage(filters, cursor),
    fetchCount: () => countRequestList(filters),
    enabled,
  });

  const refresh = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['requestPage'] });
    queryClient.invalidateQueries({ queryKey: ['requestCount'] });
    queryClient.invalidateQueries({ queryKey: ['appMetrics'] });
  }, [queryClient]);

  return { ...pager, refresh };
}
