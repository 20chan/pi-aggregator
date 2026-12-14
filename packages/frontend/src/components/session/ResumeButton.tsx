import { MAYBE_OPEN } from '@pi-aggregator/protocol';
import { useMutation, useQuery } from '@tanstack/react-query';
import { fetchResumable, spawnSession, waitForSession } from '#/lib/api';
import type { SessionSummary } from '#/lib/dtos';
import { hostsQueryOptions } from '../queries';
import { buttonClass, dangerButtonClass } from '../ui';

/** Restarts a closed session through the host daemon (owner only). */
export function ResumeButton({ summary }: { summary: SessionSummary }) {
  const hosts = useQuery(hostsQueryOptions);
  const daemon = hosts.data?.some((h) => h.id === summary.hostId && h.daemon);
  const resume = useMutation({
    mutationFn: async (force: boolean) => {
      const file = (await fetchResumable(summary.hostId)).find(
        (s) => s.id === summary.id,
      )?.file;
      if (!file) {
        throw new Error('session file not found on the host');
      }
      await spawnSession(summary.hostId, {
        cwd: summary.cwd,
        sessionFile: file,
        sessionId: summary.id,
        force,
      });
      await waitForSession(summary.hostId, summary.id);
    },
  });

  if (summary.access !== 'owner' || summary.parentSessionId || !daemon) {
    return null;
  }
  const maybeOpen = resume.error?.message.includes(MAYBE_OPEN);
  return (
    <div className="py-1 space-y-1">
      <div className="flex flex-row items-center gap-2">
        <button
          type="button"
          className={buttonClass}
          disabled={resume.isPending}
          onClick={() => resume.mutate(false)}
        >
          {resume.isPending ? 'starting pi…' : 'resume on host'}
        </button>
        {maybeOpen && (
          <button
            type="button"
            className={dangerButtonClass}
            disabled={resume.isPending}
            onClick={() => resume.mutate(true)}
          >
            resume anyway
          </button>
        )}
      </div>
      {resume.error && (
        <div className="text-red text-sm">{resume.error.message}</div>
      )}
    </div>
  );
}
