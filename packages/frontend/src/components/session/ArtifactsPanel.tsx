import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { fetchArtifacts, fetchHostFile } from '#/lib/api';
import { buttonClass, inputClass } from '../ui';
import { ImagePreview } from './ImageBlock';
import { useArtifactUrl, useSessionBase } from './SessionBaseContext';

const formatSize = (bytes: number) =>
  bytes < 1024
    ? `${bytes} B`
    : bytes < 1024 * 1024
      ? `${(bytes / 1024).toFixed(1)} KB`
      : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export function ArtifactsPanel({ canFetch }: { canFetch: boolean }) {
  const base = useSessionBase();
  const artifactUrl = useArtifactUrl();
  const queryClient = useQueryClient();
  const [path, setPath] = useState('');
  const [preview, setPreview] = useState<{ src: string; alt: string } | null>(
    null,
  );
  const artifacts = useQuery({
    queryKey: ['artifacts', base],
    queryFn: () => fetchArtifacts(base),
  });
  const fetchFile = useMutation({
    mutationFn: () => fetchHostFile(base, path),
    onSuccess: () => {
      setPath('');
      void queryClient.invalidateQueries({ queryKey: ['artifacts', base] });
    },
  });

  return (
    <div className="space-y-2">
      {canFetch && (
        <form
          className="flex flex-row gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            if (path.trim()) {
              fetchFile.mutate();
            }
          }}
        >
          <input
            className={`${inputClass} flex-1`}
            placeholder="path on the host"
            title="absolute, or relative to the session directory"
            value={path}
            onChange={(e) => setPath(e.target.value)}
            aria-label="file path"
          />
          <button
            type="submit"
            className={buttonClass}
            disabled={fetchFile.isPending}
          >
            fetch
          </button>
        </form>
      )}
      {fetchFile.error && (
        <div className="text-red">{fetchFile.error.message}</div>
      )}
      {artifacts.data?.length === 0 && (
        <div className="text-muted">No images or files yet.</div>
      )}
      <div className="grid grid-cols-3 gap-1.5">
        {artifacts.data?.map((a) =>
          a.mime.startsWith('image/') && a.mime !== 'image/svg+xml' ? (
            <button
              key={a.id}
              type="button"
              className="block border border-muted/60 aspect-square overflow-hidden cursor-zoom-in hover:border-fg"
              title={a.name ?? a.mime}
              onClick={() =>
                setPreview({ src: artifactUrl(a.id), alt: a.name ?? 'image' })
              }
            >
              <img
                src={artifactUrl(a.id)}
                alt={a.name ?? 'image'}
                loading="lazy"
                className="w-full h-full object-cover"
              />
            </button>
          ) : (
            // Non-images (and SVGs, which could run script inline) open as a download.
            <a
              key={a.id}
              href={artifactUrl(a.id)}
              target="_blank"
              rel="noreferrer"
              className="block border border-muted/60 aspect-square overflow-hidden p-1 text-xs break-all hover:border-fg"
              title={a.name ?? a.mime}
            >
              {a.name ?? a.mime}
              <div className="text-muted">{formatSize(a.size)}</div>
            </a>
          ),
        )}
      </div>
      {preview && (
        <ImagePreview {...preview} onClose={() => setPreview(null)} />
      )}
    </div>
  );
}
