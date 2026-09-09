import { useQuery } from '@tanstack/react-query';
import { fetchProjectPhases } from '../api';

export function useProjectPhases() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['projectPhases'],
    queryFn: fetchProjectPhases,
    staleTime: 60 * 1000,
  });

  return {
    phases: data || [],
    isLoading,
    error,
  };
}

