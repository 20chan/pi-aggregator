import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activeBranch, promptsOf } from '../src/lib/branch.ts';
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

test('prompts: text, numbering and the end of each run', () => {
  const at = (s: number) =>
    `2026-12-14T00:00:${String(s).padStart(2, '0')}.000Z`;
  const row = (
    id: string,
    seq: number,
    ts: string,
    role: string,
    content: unknown,
  ): EntryRow => ({
    seq,
    entry: {
      type: 'message',
      id,
      parentId: null,
      timestamp: ts,
      message: { role, content },
    },
  });
  const prompts = promptsOf([
    row('s', 1, at(0), 'system', ''),
    row('u1', 2, at(1), 'user', 'fix  the\nbug'),
    row('a1', 3, at(5), 'assistant', []),
    row('t1', 4, at(9), 'toolResult', []),
    row('u2', 5, at(20), 'user', [
      { type: 'image', data: '', mimeType: 'image/png' },
    ]),
  ]);
  assert.deepEqual(
    prompts.map((p) => [p.index, p.entryId, p.text, p.startedAt, p.endedAt]),
    [
      [1, 'u1', 'fix the bug', at(1), at(9)],
      [2, 'u2', '[image]', at(20), at(20)],
    ],
  );
});
