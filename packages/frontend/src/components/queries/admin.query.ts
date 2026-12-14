import { queryOptions } from '@tanstack/react-query';
import { fetchRetention, fetchUsers } from '#/lib/api';

export const usersQueryOptions = queryOptions({
  queryKey: ['admin', 'users'],
  queryFn: fetchUsers,
});

export const retentionQueryOptions = queryOptions({
  queryKey: ['admin', 'retention'],
  queryFn: fetchRetention,
});
