import type { SessionState, SessionSummary } from '#/lib/dtos';
import { statusOf } from '#/lib/sessionRows';
import { sessionLabel } from '#/lib/utils';
import { StatusBadge } from '../StatusBadge';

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
        <span className="font-bold truncate">{sessionLabel(s)}</span>
        <StatusBadge status={statusOf(s)} />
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
