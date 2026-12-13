import { queryOptions } from '@tanstack/react-query';
import { fetchHosts } from '#/lib/api';

export const hostsQueryOptions = queryOptions({
  queryKey: ['hosts'],
  queryFn: fetchHosts,
});
