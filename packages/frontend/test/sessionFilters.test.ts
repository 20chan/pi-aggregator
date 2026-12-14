import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  type Filter,
  filterRows,
  type SessionQuery,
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
