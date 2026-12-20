import { useIsMutating, useQuery } from '@tanstack/react-query';
import { authKey, authTransitionKey, getCurrentUser } from './authApi.js';

export function useAuth() {
  const transitioning = useIsMutating({ mutationKey: authTransitionKey, exact: true }) > 0;
  return useQuery({
    enabled: !transitioning,
    refetchOnWindowFocus: 'always',
    queryKey: authKey,
    queryFn: getCurrentUser,
    staleTime: 60_000,
  });
}
