import { queryOptions } from '@tanstack/react-query';
import { fetchHosts, fetchResumable } from '#/lib/api';

export const hostsQueryOptions = queryOptions({
  queryKey: ['hosts'],
  queryFn: fetchHosts,
});

export const resumableQueryOptions = (hostId: string) =>
  queryOptions({
    queryKey: ['resumable', hostId],
    queryFn: () => fetchResumable(hostId),
    staleTime: 60_000,
  });
