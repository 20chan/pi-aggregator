import { Page } from '@pi-aggregator/design/layouts';
import { useQueries, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import type { SortingState } from '@tanstack/react-table';
import { useState, useSyncExternalStore } from 'react';
import { PaneDivider, usePaneWidth } from '#/components/PaneDivider';
import {
  hostsQueryOptions,
  resumableQueryOptions,
  sessionsQueryOptions,
} from '#/components/queries';
import {
  FilterBar,
  FilterPanel,
  FilterSheet,
  SessionTable,
} from '#/components/sessions';
import { SessionNav } from '#/components/shell/SessionNav';
import {
  FILTER_COLUMNS,
  type Filter,
  filterRows,
  optionCounts,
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
  /** Phones show the grouped list unless the full table is asked for. */
  table?: boolean;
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
    table: search.table === true || search.table === 'true' ? true : undefined,
  }),
  component: RouteComponent,
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(sessionsQueryOptions),
      context.queryClient.ensureQueryData(hostsQueryOptions),
    ]);
  },
});

const RAIL_KEY = 'agg-filters-rail';
// Wide enough for the nav, a 15rem filter rail and the table side by side (xl).
const WIDE = matchMedia('(min-width: 80rem)');
const subscribeWide = (onChange: () => void) => {
  WIDE.addEventListener('change', onChange);
  return () => WIDE.removeEventListener('change', onChange);
};

function RouteComponent() {
  const [rail, setRail] = useState(
    () => localStorage.getItem(RAIL_KEY) !== '0',
  );
  const [sheet, setSheet] = useState(false);
  const [paneWidth, setPaneWidth, resetPaneWidth] = usePaneWidth(
    'filters',
    240,
  );
  const wide = useSyncExternalStore(subscribeWide, () => WIDE.matches);
  const toggleFilters = () => {
    if (wide) {
      localStorage.setItem(RAIL_KEY, rail ? '0' : '1');
      setRail(!rail);
    } else {
      setSheet(!sheet);
    }
  };

  const { data: sessions } = useSuspenseQuery(sessionsQueryOptions);
  const { data: hosts } = useSuspenseQuery(hostsQueryOptions);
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
  const setFilters = (filters: Filter[]) =>
    setSearch({ f: filters.length ? filters : undefined });
  const panel = (onClose: () => void) => (
    <FilterPanel
      filters={query.filters}
      onChange={setFilters}
      hosts={[...new Set(hosts.map((h) => h.name))]}
      counts={{
        host: optionCounts(rows, query, 'host'),
        status: optionCounts(rows, query, 'status'),
      }}
      onClose={onClose}
    />
  );
  return (
    <>
      {!search.table && (
        <div className="lg:hidden [--pane-x:var(--layout-padding)]">
          <SessionNav />
          <Link
            to="/"
            search={(prev) => ({ ...prev, table: true })}
            className="block px-(--pane-x) py-2 text-sm text-muted underline"
          >
            all sessions (table)
          </Link>
        </div>
      )}
      {/* At xl the filter panel runs to the bottom of the screen. */}
      <Page
        className={`xl:flex xl:flex-col xl:pb-0 ${search.table ? '' : 'max-lg:hidden'}`}
      >
        <div className="h-8 flex items-center gap-2">
          <span className="font-bold">all sessions</span>
          <span className="text-xs text-muted">{count(rows)}</span>
        </div>
        <FilterBar
          query={query}
          filtersOpen={wide ? rail : sheet}
          onToggleFilters={toggleFilters}
          onChange={(q) =>
            setSearch({
              q: q.q || undefined,
              range: q.range === 'all' ? undefined : q.range,
            })
          }
        />
        <div
          style={{ '--pane-width': `${paneWidth}px` } as React.CSSProperties}
          className={
            rail
              ? 'xl:flex-1 xl:grid xl:grid-cols-[var(--pane-width)_auto_minmax(0,1fr)]'
              : ''
          }
        >
          {rail && (
            <aside className="max-xl:hidden -ml-(--layout-padding)">
              <div className="sticky top-(--header-height) max-h-[calc(100dvh-var(--header-height))] overflow-y-auto pb-(--layout-padding)">
                {panel(toggleFilters)}
              </div>
            </aside>
          )}
          {rail && (
            <PaneDivider
              label="resize filters"
              width={paneWidth}
              onResize={setPaneWidth}
              onReset={resetPaneWidth}
              className="max-xl:hidden"
            />
          )}
          <div className="min-w-0 xl:pb-(--layout-padding)">
            <SessionTable
              rows={filtered}
              sorting={sorting}
              onSortingChange={(s) =>
                setSearch({
                  sort: s[0]
                    ? `${s[0].id}.${s[0].desc ? 'desc' : 'asc'}`
                    : undefined,
                })
              }
            />
            <div className="text-sm text-muted mt-1">
              {count(filtered)} of {count(rows)} sessions
            </div>
          </div>
        </div>
        {sheet && !wide && (
          <FilterSheet shown={count(filtered)} onClose={() => setSheet(false)}>
            {panel(() => setSheet(false))}
          </FilterSheet>
        )}
      </Page>
    </>
  );
}
