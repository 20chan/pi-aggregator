import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  type Filter,
  facetSummary,
  filterRows,
  keptOptions,
  onlyOption,
  optionCounts,
  rangeOf,
  type SessionQuery,
  setRange,
  toggleOption,
} from '../src/lib/sessionFilters.ts';
import type { SessionRow } from '../src/lib/sessionRows.ts';

const NOW = new Date('2026-12-14T12:00:00Z').getTime();
const row = (id: string, extra: Partial<SessionRow> = {}): SessionRow => ({
  id,
  hostId: 'h1',
  hostName: 'desktop',
  label: `session ${id}`,
  cwd: '/home/dev/repo/app',
  status: 'idle',
  createdAt: '2026-12-14T10:00:00Z',
  lastActiveAt: '2026-12-14T11:00:00Z',
  durationMs: 3600_000,
  prompts: 3,
  subRows: [],
  ...extra,
});
const query = (
  filters: Filter[],
  extra: Partial<SessionQuery> = {},
): SessionQuery => ({ q: '', range: 'all', filters, ...extra });
const ids = (rows: SessionRow[]): string[] =>
  rows.flatMap((r) => [r.id, ...ids(r.subRows)]);

const rows = [
  row('a'),
  row('b', {
    hostName: 'laptop',
    status: 'on disk',
    cwd: '/srv/other',
    prompts: 10,
    lastActiveAt: '2026-12-01T00:00:00Z',
  }),
  row('c', {
    status: 'working',
    durationMs: 60_000,
    subRows: [row('c1', { label: 'review diff', status: 'offline' })],
  }),
];

test('options: any of / none of', () => {
  assert.deepEqual(
    ids(
      filterRows(
        rows,
        query([{ column: 'host', operator: 'any of', value: ['laptop'] }]),
        NOW,
      ),
    ),
    ['b'],
  );
  // c is working, but its offline child matches, so c stays as context.
  assert.deepEqual(
    ids(
      filterRows(
        rows,
        query([
          {
            column: 'status',
            operator: 'none of',
            value: ['on disk', 'working'],
          },
        ]),
        NOW,
      ),
    ),
    ['a', 'c', 'c1'],
  );
});

test('string, number, duration and datetime operators, ANDed', () => {
  assert.deepEqual(
    ids(
      filterRows(
        rows,
        query([{ column: 'cwd', operator: 'does not contain', value: 'SRV' }]),
        NOW,
      ),
    ),
    ['a', 'c', 'c1'],
  );
  assert.deepEqual(
    ids(
      filterRows(
        rows,
        query([{ column: 'prompts', operator: '>=', value: '10' }]),
        NOW,
      ),
    ),
    ['b'],
  );
  assert.deepEqual(
    ids(
      filterRows(
        rows,
        query([{ column: 'duration', operator: '<', value: '5' }]),
        NOW,
      ),
    ),
    ['c'],
  );
  assert.deepEqual(
    ids(
      filterRows(
        rows,
        query([
          { column: 'lastActiveAt', operator: '<', value: '2026-12-10T00:00' },
        ]),
        NOW,
      ),
    ),
    ['b'],
  );
  assert.deepEqual(
    ids(
      filterRows(
        rows,
        query([
          { column: 'host', operator: 'any of', value: ['desktop'] },
          { column: 'prompts', operator: '=', value: '3' },
          { column: 'status', operator: 'any of', value: ['idle'] },
        ]),
        NOW,
      ),
    ),
    ['a'],
  );
});

test('a matching child keeps its parent; non-matching siblings drop', () => {
  assert.deepEqual(ids(filterRows(rows, query([], { q: 'review' }), NOW)), [
    'c',
    'c1',
  ]);
});

test('time range and unfinished filters', () => {
  assert.deepEqual(ids(filterRows(rows, query([], { range: '7d' }), NOW)), [
    'a',
    'c',
    'c1',
  ]);
  assert.equal(
    filterRows(
      rows,
      query([{ column: 'cwd', operator: 'contains', value: ' ' }]),
      NOW,
    ).length,
    3,
  );
});

test('facet checkboxes: unchecking from all excludes, back to all clears', () => {
  const all = ['desktop', 'laptop', 'server'];
  let f = toggleOption([], 'host', 'laptop', all);
  assert.deepEqual(f, [
    { column: 'host', operator: 'none of', value: ['laptop'] },
  ]);
  assert.deepEqual([...keptOptions(f, 'host', all)], ['desktop', 'server']);
  assert.equal(facetSummary(f, 'host'), 'not laptop');
  f = toggleOption(f, 'host', 'laptop', all);
  assert.deepEqual(f, []);
  assert.equal(facetSummary(f, 'host'), null);
});

test('facet "only" keeps one value; checking more adds to it', () => {
  const all = ['desktop', 'laptop', 'server'];
  let f = onlyOption([], 'host', 'desktop');
  assert.equal(facetSummary(f, 'host'), 'desktop');
  f = toggleOption(f, 'host', 'server', all);
  assert.deepEqual(f, [
    { column: 'host', operator: 'any of', value: ['desktop', 'server'] },
  ]);
  assert.equal(facetSummary(f, 'host'), '2 selected');
  assert.deepEqual(toggleOption(f, 'host', 'laptop', all), []);
});

test('range facets: min and max as >= and <=, either optional', () => {
  let f = setRange([], 'prompts', '2', '10');
  assert.deepEqual(rangeOf(f, 'prompts'), { min: '2', max: '10' });
  assert.equal(facetSummary(f, 'prompts'), '2–10');
  assert.deepEqual(ids(filterRows(rows, query(f), NOW)), ['a', 'b', 'c', 'c1']);
  f = setRange(f, 'prompts', '5', '');
  assert.equal(facetSummary(f, 'prompts'), '≥ 5');
  assert.deepEqual(ids(filterRows(rows, query(f), NOW)), ['b']);
  assert.equal(
    facetSummary(setRange([], 'duration', '', '30'), 'duration'),
    '≤ 30 min',
  );
  assert.deepEqual(setRange(f, 'prompts', '', ''), []);
});

test("option counts ignore the facet's own filter, count children too", () => {
  const q = query([{ column: 'host', operator: 'any of', value: ['laptop'] }]);
  const hosts = optionCounts(rows, q, 'host', NOW);
  assert.deepEqual(Object.fromEntries(hosts), { desktop: 3, laptop: 1 });
  const statuses = optionCounts(rows, q, 'status', NOW);
  assert.deepEqual(Object.fromEntries(statuses), { 'on disk': 1 });
});
