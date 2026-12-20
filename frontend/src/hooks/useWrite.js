import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';

// QueryClient outlives routes; a local component's isPending does not.
export function useWrite(mutationKey, options) {
  const client = useQueryClient();
  const mutation = useMutation({ gcTime: 1000, ...options, mutationKey, retry: false });
  const isPending = useIsMutating({ mutationKey, exact: true }) > 0;
  const busy = () => client.isMutating({ mutationKey, exact: true }) > 0;
  return {
    ...mutation,
    isPending,
    mutate: (values) => {
      if (!busy()) mutation.mutate(values);
    },
    mutateAsync: (values) => {
      if (busy()) return Promise.reject(new Error('This action is already in progress.'));
      return mutation.mutateAsync(values);
    },
  };
}

export const writeKey = (viewerId, action, target = '') => ['write', viewerId, action, target];
