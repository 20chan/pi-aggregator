import { cn } from '@pi-aggregator/design';
import type { SessionState, SessionSummary } from '#/lib/dtos';
import { shortPath } from '#/lib/utils';

export function StatusDot({ state }: { state: SessionState | null }) {
  const busy = state?.live?.busy;
  const label = !state?.connected ? 'offline' : busy ? 'working' : 'idle';
  return (
    <span
      title={label}
      className={cn(
        'inline-block size-2 rounded-full shrink-0',
        !state?.connected && 'bg-muted',
        state?.connected && !busy && 'bg-green',
        busy && 'bg-yellow animate-pulse',
      )}
    />
  );
}

export function SessionHeader({
  summary,
  state,
  open,
}: {
  summary: SessionSummary;
  state: SessionState | null;
  open: boolean;
}) {
  const s = state ?? summary;
  const waiting = s.live?.waitingUi;

  return (
    <div className="border-b border-muted pb-1 mb-2">
      <div className="flex flex-row items-center gap-2 min-w-0">
        <StatusDot state={s} />
        <span className="font-bold truncate">{s.name ?? shortPath(s.cwd)}</span>
        {!open && (
          <span className="text-muted text-sm shrink-0">(reconnecting)</span>
        )}
      </div>
      <div className="text-sm text-muted flex flex-row flex-wrap gap-x-3">
        <span>{summary.hostName}</span>
        <span className="truncate max-w-full">{s.cwd}</span>
        {s.model && <span>{s.model}</span>}
        {s.thinking && s.thinking !== 'off' && (
          <span>thinking {s.thinking}</span>
        )}
        {s.readOnly && <span>read-only (subagent)</span>}
      </div>
      {waiting && !s.uiRequest && (
        <div className="text-sm text-yellow">
          waiting for input on the host terminal
          {waiting.title ? `: ${waiting.title}` : ''}
        </div>
      )}
    </div>
  );
}
