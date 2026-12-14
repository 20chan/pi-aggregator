import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { findPi, readSession, scanSession } from '../src/sessions.ts';

const line = (o: unknown) => `${JSON.stringify(o)}\n`;
const message = (id: string, role: string, content: unknown) =>
  line({
    type: 'message',
    id,
    parentId: null,
    timestamp: `2026-12-14T00:0${id.length}:00.000Z`,
    message: { role, content },
  });

async function sessionFile(body: string) {
  const file = join(await mkdtemp(join(tmpdir(), 'agg-scan-')), 's.jsonl');
  await writeFile(file, body);
  return file;
}

test('scan counts prompts, takes the first as title, ignores "user" inside other text', async () => {
  const file = await sessionFile(
    line({
      type: 'session',
      id: 's1',
      cwd: '/w',
      timestamp: '2026-12-14T00:00:00.000Z',
    }) +
      message('a', 'system', 'the user said') +
      message('bb', 'user', [
        { type: 'image', data: '', mimeType: 'image/png' },
      ]) +
      message('ccc', 'user', 'fix the bug') +
      message('dddd', 'assistant', [
        { type: 'text', text: 'the "user" asked' },
      ]) +
      message('eeeee', 'toolResult', [
        { type: 'text', text: '{"role":"user"}' },
      ]) +
      message('ffffff', 'user', 'thanks'),
  );
  assert.deepEqual(await scanSession(file), {
    id: 's1',
    cwd: '/w',
    createdAt: '2026-12-14T00:00:00.000Z',
    prompts: 3,
    title: 'fix the bug',
  });
});

test('scan rejects files that are not pi sessions', async () => {
  assert.equal(
    await scanSession(await sessionFile(message('a', 'user', 'x'))),
    null,
  );
});

test('read: metadata, sanitized entries, leaf = last entry', async () => {
  const file = await sessionFile(
    line({
      type: 'session',
      id: 's2',
      cwd: '/w',
      timestamp: '2026-12-14T00:00:00.000Z',
    }) +
      line({
        type: 'model_change',
        id: 'm',
        parentId: null,
        timestamp: '',
        provider: 'p',
        modelId: 'x',
      }) +
      message('u', 'user', 'hello') +
      'not json\n',
  );
  const { session, entries } = await readSession(file);
  assert.deepEqual(session, {
    id: 's2',
    cwd: '/w',
    createdAt: '2026-12-14T00:00:00.000Z',
    model: 'p/x',
    title: 'hello',
    leafId: 'u',
  });
  assert.deepEqual(
    entries.map((e) => e.id),
    ['m', 'u'],
  );
});

test('findPi skips node_modules/.bin (pnpm puts the dev dependency first)', () => {
  const path = [
    '/repo/packages/plugin/node_modules/.bin',
    '/repo/node_modules/.bin',
    '/home/u/.pi/agent/bin',
    '/usr/bin',
  ].join(':');
  const exists = (file: string) =>
    file.endsWith('/node_modules/.bin/pi') ||
    file === '/home/u/.pi/agent/bin/pi';
  assert.equal(findPi(path, exists), '/home/u/.pi/agent/bin/pi');
  assert.equal(findPi('/repo/node_modules/.bin', exists), 'pi');
});
