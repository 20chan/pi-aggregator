import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PiEntry } from '@pi-aggregator/protocol';
import {
  chunkEntries,
  sanitizeEntry,
  stripImages,
  toolText,
} from '../src/sanitize.ts';

const entry = (id: string, extra: Record<string, unknown> = {}): PiEntry => ({
  type: 'message',
  id,
  parentId: null,
  timestamp: '2026-12-14T00:00:00.000Z',
  ...extra,
});

test('system messages are reduced to a stub', () => {
  const e = entry('a', {
    message: {
      role: 'system',
      content: '',
      sections: { big: 'x'.repeat(1000) },
      timestamp: 1,
    },
  });
  assert.deepEqual(sanitizeEntry(e).message, {
    role: 'system',
    content: '',
    timestamp: 1,
  });
});

test('other entries pass through untouched', () => {
  const e = entry('a', { message: { role: 'user', content: 'hi' } });
  assert.equal(sanitizeEntry(e), e);
});

test('compaction drops its system checkpoint', () => {
  const e: PiEntry = {
    ...entry('c'),
    type: 'compaction',
    summary: 's',
    systemMessage: { role: 'system' },
  };
  assert.equal('systemMessage' in sanitizeEntry(e), false);
  assert.equal(sanitizeEntry(e).summary, 's');
});

test('chunks respect the byte budget and keep order', () => {
  const entries = ['a', 'b', 'c', 'd'].map((id) =>
    entry(id, { pad: 'x'.repeat(100) }),
  );
  const size = JSON.stringify(entries[0]).length;
  const chunks = chunkEntries(entries, size * 2);
  assert.deepEqual(
    chunks.map((c) => c.map((e) => e.id)),
    [
      ['a', 'b'],
      ['c', 'd'],
    ],
  );
});

test('an entry bigger than the budget gets its own chunk', () => {
  const chunks = chunkEntries(
    [entry('a'), entry('big', { pad: 'x'.repeat(500) }), entry('b')],
    200,
  );
  assert.deepEqual(
    chunks.map((c) => c.map((e) => e.id)),
    [['a'], ['big'], ['b']],
  );
});

test('streaming previews drop image bytes', () => {
  const m = stripImages({
    content: [
      { type: 'image', data: 'abc', mimeType: 'image/png' },
      { type: 'text', text: 't' },
    ],
  });
  assert.deepEqual(m, {
    content: [
      { type: 'image', data: '', mimeType: 'image/png' },
      { type: 'text', text: 't' },
    ],
  });
});

test('tool text keeps the tail', () => {
  assert.equal(
    toolText({ content: [{ type: 'text', text: 'abcdef' }] }, 3),
    '…def',
  );
  assert.equal(toolText({}), undefined);
});
