import assert from 'node:assert/strict';
import { appendFile, mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { HostMessage } from '@pi-aggregator/protocol';
import { ChildTailer } from '../src/children.ts';

const line = (o: unknown) => `${JSON.stringify(o)}\n`;
const message = (
  id: string,
  parentId: string | null,
  role: string,
  content: string,
) => ({
  type: 'message',
  id,
  parentId,
  timestamp: '2026-12-14T00:00:00.000Z',
  message: { role, content, timestamp: 1 },
});

test('tails nested child sessions, resolves parents, waits for known, survives partial lines', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'agg-children-'));
  const parentFile = join(dir, '2026_parent.jsonl');
  const root = parentFile.replace(/\.jsonl$/, '');
  const child = join(root, 'run1', 'run-0', 'session.jsonl');
  const grandchild = join(
    root,
    'run1',
    'run-0',
    'session',
    'run2',
    'run-0',
    'session.jsonl',
  );
  await mkdir(join(root, 'run1', 'run-0', 'session', 'run2', 'run-0'), {
    recursive: true,
  });

  await writeFile(
    child,
    line({
      type: 'session',
      id: 'child',
      cwd: '/w',
      parentSession: parentFile,
    }) +
      line({
        type: 'model_change',
        id: 'm',
        parentId: null,
        timestamp: '',
        provider: 'p',
        modelId: 'x',
      }) +
      line(message('u1', 'm', 'user', 'do the thing')) +
      JSON.stringify(message('a1', 'u1', 'assistant', 'partial')).slice(0, 20),
  );
  await writeFile(
    grandchild,
    line({
      type: 'session',
      id: 'grandchild',
      cwd: '/w',
      parentSession: child,
    }) + line(message('g1', null, 'user', 'nested')),
  );

  const sent: HostMessage[] = [];
  const tailer = new ChildTailer(parentFile, 'parent', (m) => sent.push(m));
  await tailer.poll();

  const sessions = sent.flatMap((m) =>
    m.type === 'session' ? [m.session] : [],
  );
  assert.deepEqual(
    sessions.map((s) => [s.id, s.parentSessionId, s.runId, s.readOnly]),
    [
      ['child', 'parent', 'run1', true],
      ['grandchild', 'child', 'run1', true],
    ],
  );
  assert.equal(
    sent.filter((m) => m.type === 'entries').length,
    0,
    'nothing before known',
  );

  tailer.onKnown('child', ['m']);
  const entries = sent.flatMap((m) =>
    m.type === 'entries' && m.sessionId === 'child' ? m.entries : [],
  );
  assert.deepEqual(
    entries.map((e) => e.id),
    ['u1'],
  );
  const state = sent.findLast(
    (m) => m.type === 'state' && m.sessionId === 'child',
  );
  assert.ok(state?.type === 'state');
  assert.equal(state.model, 'p/x');
  assert.equal(state.title, 'do the thing');

  // the rest of the half-written line arrives
  await appendFile(
    child,
    `${JSON.stringify(message('a1', 'u1', 'assistant', 'partial')).slice(20)}\n`,
  );
  await tailer.poll();
  const after = sent.flatMap((m) =>
    m.type === 'entries' && m.sessionId === 'child' ? m.entries : [],
  );
  assert.deepEqual(
    after.map((e) => e.id),
    ['u1', 'a1'],
  );
});

test('a missing subagent root is fine', async () => {
  const tailer = new ChildTailer('/nonexistent/x.jsonl', 'p', () =>
    assert.fail('nothing to send'),
  );
  await tailer.poll();
});
