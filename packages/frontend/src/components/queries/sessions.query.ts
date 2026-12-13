import { queryOptions } from '@tanstack/react-query';
import { fetchSession, fetchSessions } from '#/lib/api';

export const sessionsQueryOptions = queryOptions({
  queryKey: ['sessions'],
  queryFn: fetchSessions,
});

export const sessionQueryOptions = (hostId: string, sessionId: string) =>
  queryOptions({
    queryKey: ['sessions', hostId, sessionId],
    queryFn: () => fetchSession(hostId, sessionId),
  });
