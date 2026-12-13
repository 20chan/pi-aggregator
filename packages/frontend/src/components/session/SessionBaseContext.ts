import { createContext, use } from 'react';
import type { Access } from '#/lib/dtos';

/** API base of the session being viewed (`/api/hosts/{hostId}/sessions/{sessionId}`). */
export const SessionBaseContext = createContext('');

export const useSessionBase = () => use(SessionBaseContext);

export const AccessContext = createContext<Access>('read');

export const useArtifactUrl = () => {
  const base = useSessionBase();
  return (artifactId: string) => `${base}/artifacts/${artifactId}`;
};
