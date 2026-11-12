import { useQuery } from '@tanstack/react-query';
import { fetchAllUsers } from '../lib/userService';

export const TEAM_USERS_KEY = ['users'];

/** The users collection, read once and shared by every screen for 10 minutes. */
export function useTeamUsers({ enabled = true } = {}) {
  return useQuery({
    queryKey: TEAM_USERS_KEY,
    queryFn: fetchAllUsers,
    enabled,
    staleTime: 10 * 60 * 1000,
  });
}
