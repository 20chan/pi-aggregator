import { queryOptions } from '@tanstack/react-query';
import { fetchAuthConfig, fetchMe } from '#/lib/api';

export const meQueryOptions = queryOptions({
  queryKey: ['me'],
  queryFn: fetchMe,
  staleTime: 5 * 60_000,
});

export const authConfigQueryOptions = queryOptions({
  queryKey: ['auth-config'],
  queryFn: fetchAuthConfig,
  staleTime: Number.POSITIVE_INFINITY,
});
