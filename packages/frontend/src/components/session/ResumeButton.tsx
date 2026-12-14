import { useMutation, useQuery } from '@tanstack/react-query';
import { fetchResumable, spawnSession, waitForSession } from '#/lib/api';
import type { SessionSummary } from '#/lib/dtos';
import { hostsQueryOptions } from '../queries';
import { buttonClass } from '../ui';

/** Restarts a closed session through the host daemon (owner only). */
export function ResumeButton({ summary }: { summary: SessionSummary }) {
  const hosts = useQuery(hostsQueryOptions);
  const daemon = hosts.data?.some((h) => h.id === summary.hostId && h.daemon);
  const resume = useMutation({
    mutationFn: async () => {
      const file = (await fetchResumable(summary.hostId)).find(
        (s) => s.id === summary.id,
      )?.file;
      if (!file) {
        throw new Error(
          'session file not found on the host (only the 200 most recent are listed)',
        );
      }
      await spawnSession(summary.hostId, {
        cwd: summary.cwd,
        sessionFile: file,
      });
      await waitForSession(summary.hostId, summary.id);
    },
  });

  if (summary.access !== 'owner' || summary.parentSessionId || !daemon) {
    return null;
  }
  return (
    <div className="py-1 flex flex-row items-center gap-2">
      <button
        type="button"
        className={buttonClass}
        disabled={resume.isPending}
        onClick={() => resume.mutate()}
      >
        {resume.isPending ? 'starting pi…' : 'resume on host'}
      </button>
      {resume.error && (
        <span className="text-red text-sm">{resume.error.message}</span>
      )}
    </div>
  );
}
