import { useQuery } from '@tanstack/react-query';
import { fetchAppMetrics, ensureAppMetrics } from '../lib/firestore/metrics';

export function useAppMetrics() {
  return useQuery({
    queryKey: ['appMetrics'],
    queryFn: async () => {
      const data = await fetchAppMetrics();
      if (data) return data;
      return ensureAppMetrics();
    },
    staleTime: 5 * 60 * 1000,
  });
}
