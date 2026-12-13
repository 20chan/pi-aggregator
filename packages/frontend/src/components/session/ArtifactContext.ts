import { createContext, use } from 'react';

/** Builds artifact URLs for the session being viewed. */
export const ArtifactContext = createContext<(artifactId: string) => string>(
  (id) => id,
);

export const useArtifactUrl = () => use(ArtifactContext);
