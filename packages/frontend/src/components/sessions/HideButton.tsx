import { useMutation, useQueryClient } from '@tanstack/react-query';
import { sessionPath, setHidden } from '#/lib/api';
import type { SessionRow } from '#/lib/sessionRows';

/** Hides a closed session (mirrored or only on disk) from the lists; owners only. */
export function HideButton({ row }: { row: SessionRow }) {
  const queryClient = useQueryClient();
  const hide = useMutation({
    mutationFn: () =>
      setHidden(sessionPath(row.hostId, row.id), true, row.label),
    onSuccess: () =>
      Promise.all(
        [['sessions'], ['resumable', row.hostId], ['hidden']].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ),
  });
  const owner = row.file !== undefined || row.summary?.access === 'owner';
  if (!owner || (row.status !== 'offline' && row.status !== 'on disk')) {
    return null;
  }
  return (
    <button
      type="button"
      title={
        hide.error?.message ??
        'hide from the lists; it comes back when pi opens it again'
      }
      // Above the row-wide link; shown on hover, always on touch screens.
      className="relative z-10 text-xs text-muted underline cursor-pointer hover:text-fg opacity-0 group-hover:opacity-100 focus:opacity-100 pointer-coarse:opacity-100"
      disabled={hide.isPending}
      onClick={() => hide.mutate()}
    >
      hide
    </button>
  );
}
