import { Box } from '@pi-aggregator/design/components';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { fetchResumable, spawnSession, waitForSession } from '#/lib/api';
import type { HostSummary } from '#/lib/dtos';
import { formatAgo, shortPath } from '#/lib/utils';
import { buttonClass, inputClass } from '../ui';

export function StartSession({ hosts }: { hosts: HostSummary[] }) {
  const daemons = hosts.filter((h) => h.daemon && h.access === 'owner');
  const [hostId, setHostId] = useState(daemons[0]?.id ?? '');
  const [cwd, setCwd] = useState('');
  const navigate = useNavigate();

  const resumable = useQuery({
    queryKey: ['resumable', hostId],
    queryFn: () => fetchResumable(hostId),
    enabled: hostId !== '',
  });
  const start = useMutation({
    mutationFn: async (body: { cwd: string; sessionFile?: string }) => {
      const { sessionId } = await spawnSession(hostId, body);
      await waitForSession(hostId, sessionId);
      await navigate({
        to: '/s/$hostId/$sessionId',
        params: { hostId, sessionId },
      });
    },
  });

  if (daemons.length === 0) {
    return (
      <Box>
        <Box.Header title="start a session" uppercase />
        <p>No machine runs the host daemon. On a paired machine, run:</p>
        <pre className="bg-fg/10 p-1 my-1 overflow-x-auto">pi-agg host</pre>
        <p className="text-muted text-sm">
          It keeps a connection open so this page can start, resume and stop
          headless pi sessions there, and answer their dialogs.
        </p>
      </Box>
    );
  }

  const recentCwds = [...new Set(resumable.data?.map((s) => s.cwd))].slice(
    0,
    20,
  );

  return (
    <>
      <Box>
        <Box.Header title="start a session" uppercase />
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (cwd.trim()) {
              start.mutate({ cwd: cwd.trim() });
            }
          }}
        >
          <label className="flex flex-row gap-2 items-center">
            <span className="text-muted w-12 shrink-0">host</span>
            <select
              className={`${inputClass} flex-1`}
              value={hostId}
              onChange={(e) => setHostId(e.target.value)}
            >
              {daemons.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-row gap-2 items-center">
            <span className="text-muted w-12 shrink-0">dir</span>
            <input
              className={`${inputClass} flex-1`}
              value={cwd}
              onChange={(e) => setCwd(e.target.value)}
              list="recent-cwds"
              placeholder="~/repo/project"
              autoCapitalize="off"
              autoCorrect="off"
            />
            <datalist id="recent-cwds">
              {recentCwds.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>
          <button
            type="submit"
            className={buttonClass}
            disabled={start.isPending}
          >
            {start.isPending ? 'starting…' : 'start'}
          </button>
          {start.error && (
            <span className="text-red ml-2">{start.error.message}</span>
          )}
        </form>
      </Box>
      <Box>
        <Box.Header title="resume" uppercase />
        {resumable.error && (
          <div className="text-red">{resumable.error.message}</div>
        )}
        {resumable.data?.length === 0 && (
          <div className="text-muted">No sessions on this host.</div>
        )}
        <ul>
          {resumable.data?.map((s) => (
            <li
              key={s.file}
              className="flex flex-row items-center gap-2 py-1 border-b border-muted/30 min-w-0"
            >
              <span className="flex-1 min-w-0 truncate" title={s.cwd}>
                {shortPath(s.cwd)}
              </span>
              <span className="text-sm text-muted shrink-0">
                {formatAgo(s.modifiedAt)}
              </span>
              <button
                type="button"
                className={buttonClass}
                disabled={start.isPending}
                onClick={() =>
                  start.mutate({ cwd: s.cwd, sessionFile: s.file })
                }
              >
                resume
              </button>
            </li>
          ))}
        </ul>
      </Box>
    </>
  );
}
