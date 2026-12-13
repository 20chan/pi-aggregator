import { queryOptions } from '@tanstack/react-query';
import { fetchMe } from '#/lib/api';

export const meQueryOptions = queryOptions({
  queryKey: ['me'],
  queryFn: fetchMe,
  staleTime: 5 * 60_000,
});
