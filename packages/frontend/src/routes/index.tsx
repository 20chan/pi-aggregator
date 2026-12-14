import { Page } from '@pi-aggregator/design/layouts';
import { useQueries, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import type { SortingState } from '@tanstack/react-table';
import {
  hostsQueryOptions,
  resumableQueryOptions,
  sessionsQueryOptions,
} from '#/components/queries';
import {
  FilterBar,
  NewSessionButton,
  SessionTable,
  useHostEvents,
} from '#/components/sessions';
import {
  FILTER_COLUMNS,
  type Filter,
  filterRows,
  RANGES,
  type Range,
} from '#/lib/sessionFilters';
import { buildRows } from '#/lib/sessionRows';

interface SessionsSearch {
  q?: string;
  range?: Range;
  f?: Filter[];
  /** `<column>.<asc|desc>` */
  sort?: string;
}

const isFilter = (f: unknown): f is Filter => {
  const x = f as Filter;
  return (
    typeof x === 'object' &&
    x !== null &&
    x.column in FILTER_COLUMNS &&
    typeof x.operator === 'string' &&
    (typeof x.value === 'string' ||
      (Array.isArray(x.value) && x.value.every((v) => typeof v === 'string')))
  );
};

export const Route = createFileRoute('/')({
  validateSearch: (search: Record<string, unknown>): SessionsSearch => ({
    q: typeof search.q === 'string' && search.q ? search.q : undefined,
    range:
      typeof search.range === 'string' &&
      search.range in RANGES &&
      search.range !== 'all'
        ? (search.range as Range)
        : undefined,
    f:
      Array.isArray(search.f) && search.f.length > 0
        ? search.f.filter(isFilter)
        : undefined,
    sort:
      typeof search.sort === 'string' && /^\w+\.(asc|desc)$/.test(search.sort)
        ? search.sort
        : undefined,
  }),
  component: RouteComponent,
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(sessionsQueryOptions),
      context.queryClient.ensureQueryData(hostsQueryOptions),
    ]);
  },
});

function RouteComponent() {
  const { data: sessions } = useSuspenseQuery(sessionsQueryOptions);
  const { data: hosts } = useSuspenseQuery(hostsQueryOptions);
  useHostEvents();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  const daemonHosts = hosts.filter((h) => h.daemon && h.access === 'owner');
  const disk = useQueries({
    queries: daemonHosts.map((h) => resumableQueryOptions(h.id)),
  });
  const rows = buildRows(
    hosts,
    sessions,
    new Map(daemonHosts.map((h, i) => [h.id, disk[i].data ?? []])),
  );
  const query = {
    q: search.q ?? '',
    range: search.range ?? 'all',
    filters: search.f ?? [],
  };
  const filtered = filterRows(rows, query);
  const [sortId, sortDir] = (search.sort ?? 'lastActiveAt.desc').split('.');
  const sorting: SortingState = [{ id: sortId, desc: sortDir === 'desc' }];

  const setSearch = (next: Partial<SessionsSearch>) =>
    navigate({ search: (prev) => ({ ...prev, ...next }), replace: true });

  if (hosts.length === 0) {
    return (
      <Page>
        <p className="text-muted">
          No machines yet. Connect one on the{' '}
          <Link to="/hosts" className="underline">
            hosts
          </Link>{' '}
          page, then start pi there.
        </p>
      </Page>
    );
  }

  const count = (list: typeof rows): number =>
    list.reduce((n, r) => n + 1 + count(r.subRows), 0);
  return (
    <Page>
      <FilterBar
        query={{
          q: search.q ?? '',
          range: search.range ?? 'all',
          filters: search.f ?? [],
        }}
        hosts={[...new Set(rows.map((r) => r.hostName))]}
        onChange={(q) =>
          setSearch({
            q: q.q || undefined,
            range: q.range === 'all' ? undefined : q.range,
            f: q.filters.length ? q.filters : undefined,
          })
        }
      >
        <NewSessionButton
          hosts={hosts}
          recentCwds={[
            ...new Set(
              [...rows]
                .sort((a, b) => b.lastActiveAt.localeCompare(a.lastActiveAt))
                .map((r) => r.cwd),
            ),
          ].slice(0, 30)}
        />
      </FilterBar>
      <SessionTable
        rows={filtered}
        sorting={sorting}
        onSortingChange={(s) =>
          setSearch({
            sort: s[0] ? `${s[0].id}.${s[0].desc ? 'desc' : 'asc'}` : undefined,
          })
        }
      />
      <div className="text-sm text-muted mt-1">
        {count(filtered)} of {count(rows)} sessions
      </div>
    </Page>
  );
}
