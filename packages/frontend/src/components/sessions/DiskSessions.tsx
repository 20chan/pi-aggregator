import type { ResumableSession } from '@pi-aggregator/protocol';
import { useMutation } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { importSession } from '#/lib/api';
import { formatAgo, shortPath } from '#/lib/utils';

const SHOWN = 10;

function DiskRow({
  hostId,
  session,
}: {
  hostId: string;
  session: ResumableSession;
}) {
  const navigate = useNavigate();
  const open = useMutation({
    mutationFn: async () => {
      const { sessionId } = await importSession(hostId, session.file);
      await navigate({
        to: '/s/$hostId/$sessionId',
        params: { hostId, sessionId },
      });
    },
  });
  return (
    <li>
      <button
        type="button"
        className="w-full flex flex-row items-center gap-2 py-1 hover:bg-fg/10 min-w-0 text-left cursor-pointer text-muted"
        disabled={open.isPending}
        onClick={() => open.mutate()}
        title={session.cwd}
      >
        <span className="inline-block size-2 rounded-full shrink-0 border border-muted" />
        <span className="truncate flex-1 min-w-0">
          {open.isPending
            ? 'opening…'
            : (session.title ?? shortPath(session.cwd))}
        </span>
        <span className="text-sm shrink-0">
          {formatAgo(session.modifiedAt)}
        </span>
      </button>
      {open.error && (
        <div className="text-red text-sm">{open.error.message}</div>
      )}
    </li>
  );
}

/** Closed sessions found on the host's disk that aren't mirrored yet. */
export function DiskSessions({
  hostId,
  sessions,
}: {
  hostId: string;
  sessions: ResumableSession[];
}) {
  const [all, setAll] = useState(false);
  if (sessions.length === 0) {
    return null;
  }
  const shown = all ? sessions : sessions.slice(0, SHOWN);
  return (
    <div className="mt-1 pt-1 border-t border-muted/50">
      <div className="text-sm text-muted">on disk</div>
      <ul>
        {shown.map((s) => (
          <DiskRow key={s.file} hostId={hostId} session={s} />
        ))}
      </ul>
      {sessions.length > SHOWN && (
        <button
          type="button"
          className="text-sm text-muted underline cursor-pointer"
          onClick={() => setAll(!all)}
        >
          {all ? 'show fewer' : `show ${sessions.length - SHOWN} more`}
        </button>
      )}
    </div>
  );
}
