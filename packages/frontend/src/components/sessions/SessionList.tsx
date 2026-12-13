import { Box } from '@pi-aggregator/design/components';
import { Link } from '@tanstack/react-router';
import type { HostSummary, SessionSummary } from '#/lib/dtos';
import { formatAgo, sessionLabel } from '#/lib/utils';
import { StatusDot } from '../session/SessionHeader';

function SessionRow({
  session,
  childrenOf,
  depth,
}: {
  session: SessionSummary;
  childrenOf: Map<string, SessionSummary[]>;
  depth: number;
}) {
  const kids = childrenOf.get(session.id) ?? [];
  return (
    <li>
      <Link
        to="/s/$hostId/$sessionId"
        params={{ hostId: session.hostId, sessionId: session.id }}
        className="flex flex-row items-center gap-2 py-1 hover:bg-fg/10 min-w-0"
        style={{ paddingLeft: `${depth}rem` }}
      >
        <StatusDot state={session} />
        <span className="truncate flex-1 min-w-0">
          {depth > 0 && <span className="text-muted">↳ </span>}
          {sessionLabel(session)}
          {session.live?.waitingUi && (
            <span className="text-yellow"> · needs input</span>
          )}
        </span>
        <span className="text-sm text-muted shrink-0">
          {formatAgo(session.updatedAt)}
        </span>
      </Link>
      {kids.length > 0 && (
        <ul>
          {kids.map((kid) => (
            <SessionRow
              key={kid.id}
              session={kid}
              childrenOf={childrenOf}
              depth={depth + 1}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export interface SessionListProps {
  hosts: HostSummary[];
  sessions: SessionSummary[];
}

export function SessionList({ hosts, sessions }: SessionListProps) {
  const ids = new Set(sessions.map((s) => s.id));
  const childrenOf = new Map<string, SessionSummary[]>();
  for (const s of sessions) {
    if (s.parentSessionId && ids.has(s.parentSessionId)) {
      childrenOf.set(s.parentSessionId, [
        ...(childrenOf.get(s.parentSessionId) ?? []),
        s,
      ]);
    }
  }
  const roots = sessions.filter(
    (s) => !s.parentSessionId || !ids.has(s.parentSessionId),
  );
  const hostNames = new Map(hosts.map((h) => [h.id, h]));
  const byHost = Map.groupBy(roots, (s) => s.hostId);

  if (sessions.length === 0) {
    return (
      <p className="text-muted">
        No sessions yet. Connect a machine on the{' '}
        <Link to="/hosts" className="underline">
          hosts
        </Link>{' '}
        page, then start pi there.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-(--layout-gap)">
      {[...byHost.entries()].map(([hostId, list]) => {
        const host = hostNames.get(hostId);
        return (
          <Box key={hostId}>
            <Box.Header
              title={
                <span className="flex flex-row items-center gap-2">
                  <span className={host?.online ? 'text-green' : 'text-muted'}>
                    ●
                  </span>
                  {list[0].hostName}
                  {host && host.access !== 'owner' && (
                    <span className="font-normal text-muted">
                      {host.ownerName}'s
                    </span>
                  )}
                </span>
              }
            />
            <ul>
              {list.map((s) => (
                <SessionRow
                  key={s.id}
                  session={s}
                  childrenOf={childrenOf}
                  depth={0}
                />
              ))}
            </ul>
          </Box>
        );
      })}
    </div>
  );
}
