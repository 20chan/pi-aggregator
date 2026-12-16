import { cn } from '@pi-aggregator/design';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import type { RowStatus, SessionRow } from '#/lib/sessionRows';
import { buildRows } from '#/lib/sessionRows';
import { shortAgo } from '#/lib/utils';
import { hostsQueryOptions, sessionsQueryOptions } from '../queries';

// Only states that need attention keep their color; the rest stay quiet next to the transcript.
const DOT: Record<RowStatus, string> = {
  working: 'bg-yellow ring-2 ring-yellow/30',
  'needs input': 'bg-red',
  idle: 'bg-muted/70',
  offline: 'bg-muted/40',
  'on disk': 'border border-muted',
};

function Item({
  row,
  depth,
  current,
}: {
  row: SessionRow;
  depth: number;
  current: string | undefined;
}) {
  const on = row.id === current;
  return (
    <>
      <Link
        to="/s/$hostId/$sessionId"
        params={{ hostId: row.hostId, sessionId: row.id }}
        className={cn(
          'h-8 grid grid-cols-[0.5rem_minmax(0,1fr)_auto] items-center gap-2.5 px-(--pane-x) text-sm',
          on
            ? 'bg-fg/6 shadow-[inset_2px_0_0_var(--color-muted)] text-fg'
            : 'text-fg/80 hover:bg-fg/4',
        )}
        style={
          depth
            ? { paddingLeft: `calc(var(--pane-x) + ${depth * 1.25}rem)` }
            : undefined
        }
      >
        <span className={cn('size-2 rounded-full', DOT[row.status])} />
        <span className={cn('truncate', depth > 0 && !on && 'text-muted')}>
          {row.label}
        </span>
        <span
          className={cn(
            'text-xs',
            row.status === 'needs input' ? 'text-red' : 'text-muted',
          )}
        >
          {row.status === 'needs input' ? 'input' : shortAgo(row.lastActiveAt)}
        </span>
      </Link>
      {row.subRows.map((child) => (
        <Item key={child.id} row={child} depth={depth + 1} current={current} />
      ))}
    </>
  );
}

/** Mirrored sessions grouped by machine, newest first; the full table is the "all sessions" page. */
export function SessionNav() {
  const sessions = useQuery(sessionsQueryOptions).data ?? [];
  const hosts = useQuery(hostsQueryOptions).data ?? [];
  const params = useParams({ strict: false }) as { sessionId?: string };
  const rows = buildRows(hosts, sessions, new Map()).sort((a, b) =>
    b.lastActiveAt.localeCompare(a.lastActiveAt),
  );
  const groups = hosts
    .filter((h) => !h.revokedAt)
    .map((h) => ({ host: h, rows: rows.filter((r) => r.hostId === h.id) }))
    .filter((g) => g.rows.length > 0);

  if (groups.length === 0) {
    return (
      <p className="px-(--pane-x) py-2 text-sm text-muted">No sessions yet.</p>
    );
  }
  return (
    <div className="pb-2">
      {groups.map(({ host, rows }, i) => (
        <section key={host.id}>
          <div
            className={cn(
              'px-(--pane-x) pb-0.5 text-xs text-muted',
              i === 0 ? 'pt-1.5' : 'pt-3',
            )}
          >
            {host.name}
            {!host.online && ' · offline'}
          </div>
          {rows.map((row) => (
            <Item key={row.id} row={row} depth={0} current={params.sessionId} />
          ))}
        </section>
      ))}
    </div>
  );
}
