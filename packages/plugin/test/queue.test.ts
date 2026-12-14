import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FollowUpQueue, QueueTracker } from '../src/queue.ts';

test('steering is delivered before follow-ups, oldest first', () => {
  const q = new QueueTracker();
  q.onInput('f1', 'followUp', 0);
  q.onInput('s1', 'steer', 0);
  q.onInput('f2', 'followUp', 0);
  q.onInput('s2', 'steer', 0);
  q.onInput('idle prompt', undefined, 0);
  assert.deepEqual(
    q.list.map((i) => i.text),
    ['f1', 's1', 'f2', 's2'],
  );
  q.onUserMessage();
  q.onUserMessage();
  assert.deepEqual(
    q.list.map((i) => i.text),
    ['f1', 'f2'],
  );
  q.onUserMessage();
  assert.deepEqual(q.list, [{ mode: 'followUp', text: 'f2' }]);
});

test('nothing pending clears it, except items pi may not have queued yet', () => {
  const q = new QueueTracker();
  q.onInput('old', 'followUp', 0);
  q.onInput('new', 'followUp', 5000);
  q.sync(true, 6000);
  assert.equal(q.list.length, 2);
  q.sync(false, 6000);
  assert.deepEqual(
    q.list.map((i) => i.text),
    ['new'],
  );
  q.sync(false, 9000);
  assert.deepEqual(q.list, []);
});

test('a user message with nothing queued changes nothing', () => {
  const q = new QueueTracker();
  q.onUserMessage();
  assert.deepEqual(q.list, []);
});

test('follow-up queue: edit keeps images, reorder, remove, take', () => {
  const q = new FollowUpQueue();
  const a = q.add([{ type: 'text', text: 'a' }]);
  const b = q.add([
    { type: 'text', text: 'b' },
    { type: 'image', data: 'x', mimeType: 'image/png' },
  ]);
  const c = q.add([{ type: 'text', text: 'c' }]);
  q.edit(b.id, 'b edited');
  assert.deepEqual(
    q.list.map((i) => [i.text, i.images]),
    [
      ['a', undefined],
      ['b edited', 1],
      ['c', undefined],
    ],
  );
  q.move(c.id, -1);
  q.move(a.id, -1);
  assert.deepEqual(
    q.list.map((i) => i.text),
    ['a', 'c', 'b edited'],
  );
  q.remove(a.id);
  assert.throws(() => q.remove(a.id), /already sent or removed/);
  q.edit(c.id, '  ');
  assert.deepEqual(
    q.list.map((i) => i.text),
    ['b edited'],
    'emptied text-only item is dropped',
  );
  assert.deepEqual(
    q.take().map((i) => FollowUpQueue.text(i.content)),
    ['b edited'],
  );
  assert.deepEqual(q.list, []);
});
