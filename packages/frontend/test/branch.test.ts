import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activeBranch } from '../src/lib/branch.ts';
import type { EntryRow } from '../src/lib/dtos/session.ts';

const rows = (...specs: [string, string | null, number][]) =>
  new Map<string, EntryRow>(
    specs.map(([id, parentId, seq]) => [
      id,
      { seq, entry: { type: 'message', id, parentId, timestamp: '' } },
    ]),
  );
const ids = (branch: EntryRow[]) => branch.map((r) => r.entry.id);

test('follows the newest entry when it descends from the leaf', () => {
  const entries = rows(['a', null, 1], ['b', 'a', 2], ['c', 'b', 3]);
  assert.deepEqual(ids(activeBranch(entries, 'b')), ['a', 'b', 'c']);
});

test('uses the leaf after navigating back to another branch', () => {
  const entries = rows(
    ['a', null, 1],
    ['b', 'a', 2],
    ['c', 'b', 3],
    ['x', 'a', 4],
    ['y', 'b', 5],
  );
  assert.deepEqual(ids(activeBranch(entries, 'x')), ['a', 'x']);
});

test('without a known leaf, the newest chain', () => {
  const entries = rows(['a', null, 1], ['b', 'a', 2]);
  assert.deepEqual(ids(activeBranch(entries, null)), ['a', 'b']);
  assert.deepEqual(ids(activeBranch(entries, 'missing')), ['a', 'b']);
});

test('missing parents cut the chain instead of failing', () => {
  const entries = rows(['b', 'a', 2], ['c', 'b', 3]);
  assert.deepEqual(ids(activeBranch(entries, 'c')), ['b', 'c']);
});

test('empty', () => {
  assert.deepEqual(activeBranch(new Map(), null), []);
});
