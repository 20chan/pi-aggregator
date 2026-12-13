import { createContext, use } from 'react';

/** API base of the session being viewed (`/api/hosts/{hostId}/sessions/{sessionId}`). */
export const SessionBaseContext = createContext('');

export const useSessionBase = () => use(SessionBaseContext);

export const useArtifactUrl = () => {
  const base = useSessionBase();
  return (artifactId: string) => `${base}/artifacts/${artifactId}`;
};
