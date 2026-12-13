import { useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchHostFile } from '#/lib/api';
import { useArtifactUrl, useSessionBase } from './SessionBaseContext';

/** "fetch" → copies the file from the host, then links to it. */
export function FileFetch({ path }: { path: string }) {
  const base = useSessionBase();
  const artifactUrl = useArtifactUrl();
  const queryClient = useQueryClient();
  const fetchFile = useMutation({
    mutationFn: () => fetchHostFile(base, path),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['artifacts', base] }),
  });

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
