import { useMutation, useQueryClient } from '@tanstack/react-query';
import { use } from 'react';
import { fetchHostFile } from '#/lib/api';
import {
  AccessContext,
  useArtifactUrl,
  useSessionBase,
} from './SessionBaseContext';

export function FileFetch({ path }: { path: string }) {
  const base = useSessionBase();
  const artifactUrl = useArtifactUrl();
  const queryClient = useQueryClient();
  const fetchFile = useMutation({
    mutationFn: () => fetchHostFile(base, path),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['artifacts', base] }),
  });

  if (use(AccessContext) !== 'owner') {
    return null;
  }
  if (fetchFile.data) {
    return (
      <a
        href={artifactUrl(fetchFile.data.id)}
        target="_blank"
        rel="noreferrer"
        className="underline"
      >
        open {fetchFile.data.name ?? path}
      </a>
    );
  }
  return (
    <span>
      <button
        type="button"
        className="underline text-muted cursor-pointer"
        disabled={fetchFile.isPending}
        onClick={() => fetchFile.mutate()}
      >
        {fetchFile.isPending ? 'fetching…' : `fetch ${path}`}
      </button>
      {fetchFile.error && (
        <span className="text-red"> {fetchFile.error.message}</span>
      )}
    </span>
  );
}
