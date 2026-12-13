import { useMutation } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Pencil } from 'lucide-react';
import { createContext, use } from 'react';
import { forkSession, sessionPath, waitForSession } from '#/lib/api';
import { setDraft } from '#/lib/drafts';
import { useSessionBase } from './SessionBaseContext';

/** hostId when the session is headless and connected (pi RPC `fork` is available), else null. */
export const ForkContext = createContext<string | null>(null);

export function ForkButton({ entryId }: { entryId: string }) {
  const hostId = use(ForkContext);
  const base = useSessionBase();
  const navigate = useNavigate();
  const fork = useMutation({
    mutationFn: async () => {
      if (!hostId) {
        throw new Error('not forkable');
      }
      const { sessionId, text } = await forkSession(base, entryId);
      await waitForSession(hostId, sessionId);
      setDraft(sessionPath(hostId, sessionId), text ?? '');
      await navigate({
        to: '/s/$hostId/$sessionId',
        params: { hostId, sessionId },
      });
    },
  });

  if (!hostId) {
    return null;
  }
  return (
    <span className="float-right ml-2 text-sm">
      <button
        type="button"
        aria-label="edit and resend from here"
        title="edit and resend from here (forks a new session)"
        className="text-muted hover:text-fg cursor-pointer"
        disabled={fork.isPending}
        onClick={() => fork.mutate()}
      >
        <Pencil size={14} />
      </button>
      {fork.error && <span className="text-red"> {fork.error.message}</span>}
    </span>
  );
}
