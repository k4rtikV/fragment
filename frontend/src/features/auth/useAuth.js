import { useQuery } from '@tanstack/react-query';
import { authKey, getCurrentUser } from './authApi.js';

export function useAuth() {
  return useQuery({
    queryKey: authKey,
    queryFn: getCurrentUser,
    staleTime: 60_000,
  });
}
