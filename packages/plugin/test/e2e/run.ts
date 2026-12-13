// End-to-end: real Aggregator.Api + real pi (RPC mode) + fake LLM.
// Usage: dotnet build && node packages/plugin/test/e2e/run.ts
import assert from 'node:assert/strict';
import { startFakeLlm } from './fake-llm.ts';
import { makeAgentDir, startPi, startServer, Web, waitFor } from './harness.ts';

type Summary = {
  id: string;
  hostId: string;
  connected: boolean;
  live: { busy: boolean } | null;
  status: string;
  name: string | null;
  cwd: string;
  model: string | null;
};
type EntryRow = {
  seq: number;
  entry: { type: string; message?: { role: string; content: unknown } };
};

const text = (content: unknown) =>
  typeof content === 'string'
    ? content
    : (content as { type: string; text?: string }[])
        .map((c) => c.text ?? '')
        .join('');

const llm = await startFakeLlm(5499, 60);
const server = await startServer(5401);
const web = new Web(server.url);
const failures: string[] = [];

async function step(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    console.log(`✔ ${name}`);
  } catch (e) {
    failures.push(name);
    console.log(`✘ ${name}\n  ${e instanceof Error ? e.stack : e}`);
  }
}

let pi: Awaited<ReturnType<typeof startPi>> | undefined;
let session: Summary | undefined;
const entriesOf = async () =>
  web.req<EntryRow[]>(
    'GET',
    `/api/hosts/${session?.hostId}/sessions/${session?.id}/entries`,
  );

try {
  await web.login('alice');

  await step('pair a host with a one-time code', async () => {
    const { code } = await web.req<{ code: string }>(
      'POST',
      '/api/hosts/pairing-codes',
    );
    const paired = await web.req<{ hostId: string; token: string }>(
      'POST',
      '/api/hosts/pair',
      { code, hostName: 'e2e' },
    );
    assert.ok(paired.token.length > 30);
    await assert.rejects(
      web.req('POST', '/api/hosts/pair', { code, hostName: 'again' }),
      /invalid or expired/,
    );
    const dirs = await makeAgentDir({
      url: server.url,
      hostId: paired.hostId,
      hostName: 'e2e',
      token: paired.token,
    });
    pi = await startPi(dirs);
  });

  await step('session appears live with metadata', async () => {
    session = await waitFor('session', async () =>
      (await web.req<Summary[]>('GET', '/api/sessions')).find(
        (s) => s.connected,
      ),
    );
    assert.equal(session.model, 'fake/echo');
    assert.ok(session.cwd.includes('agg-e2e-pi-'));
  });

  await step('a prompt is mirrored: entries, deltas, busy state', async () => {
    assert.ok(pi && session);
    const sse = web.sse(
      `/api/hosts/${session.hostId}/sessions/${session.id}/events`,
    );
    await waitFor('sse state', async () =>
      sse.events.some((e) => e.event === 'state'),
    );

    await pi.request({ type: 'prompt', message: 'hello there' });
    await waitFor('settled', async () => pi?.count('agent_settled'));

    const entries = await waitFor('entries', async () => {
      const rows = await entriesOf();
      return rows.some((r) => r.entry.message?.role === 'assistant') && rows;
    });
    const user = entries.find((r) => r.entry.message?.role === 'user');
    const assistant = entries.find(
      (r) => r.entry.message?.role === 'assistant',
    );
    assert.equal(text(user?.entry.message?.content), 'hello there');
    assert.equal(text(assistant?.entry.message?.content), 'echo: hello there');

    await waitFor(
      'sse entries',
      async () => sse.events.filter((e) => e.event === 'entry').length >= 2,
    );
    assert.ok(
      sse.events.some((e) => e.event === 'delta'),
      'streamed deltas',
    );
    const busy = sse.events
      .filter((e) => e.event === 'state')
      .map((e) => (e.data as Summary).live?.busy);
    assert.ok(
      busy.includes(true) && busy.at(-1) === false,
      `busy went true then false: ${busy}`,
    );
    sse.stop();
  });

  await step('SSE resumes after Last-Event-ID without duplicates', async () => {
    const all = await entriesOf();
    const sse = web.sse(
      `/api/hosts/${session?.hostId}/sessions/${session?.id}/events?after=${all[0].seq}`,
    );
    await waitFor('backlog', async () =>
      sse.events.some((e) => e.event === 'state'),
    );
    const seqs = sse.events
      .filter((e) => e.event === 'entry')
      .map((e) => Number(e.id));
    assert.deepEqual(
      seqs,
      all.slice(1).map((r) => r.seq),
    );
    sse.stop();
  });

  await step('transcripts are encrypted at rest', async () => {
    const { execFileSync } = await import('node:child_process');
    const { readdirSync } = await import('node:fs');
    const file = readdirSync(`${server.dbDir}/users`).find((f) =>
      f.endsWith('.db'),
    );
    const dump = execFileSync('sqlite3', [
      `${server.dbDir}/users/${file}`,
      '.dump',
    ]).toString();
    assert.ok(
      !dump.includes('hello there') && !dump.includes('agg-e2e-pi-'),
      'plaintext found in user db',
    );
  });

  const base = () => `/api/hosts/${session?.hostId}/sessions/${session?.id}`;
  const userTexts = async () =>
    (await entriesOf())
      .filter((r) => r.entry.message?.role === 'user')
      .map((r) => text(r.entry.message?.content));
  const waitIdle = async () =>
    await waitFor('idle', async () => {
      const s = await web.req<Summary>('GET', base());
      return s.live && !s.live.busy;
    });

  await step('web prompt starts a run when idle', async () => {
    await web.req('POST', `${base()}/prompt`, {
      text: 'from the phone',
      mode: 'queue',
    });
    await waitFor('reply', async () =>
      (await entriesOf()).some(
        (r) => text(r.entry.message?.content ?? '') === 'echo: from the phone',
      ),
    );
    await waitIdle();
  });

  await step(
    'queue while busy: edit, reorder, delete, then dispatch in order',
    async () => {
      const long = `slow ${'x'.repeat(90)}`;
      await web.req('POST', `${base()}/prompt`, { text: long, mode: 'queue' });
      await waitFor(
        'busy',
        async () => (await web.req<Summary>('GET', base())).live?.busy,
      );
      for (const t of ['q1', 'q2', 'q3']) {
        const r = await web.req<{ delivered: string }>(
          'POST',
          `${base()}/prompt`,
          { text: t, mode: 'queue' },
        );
        assert.equal(r.delivered, 'queued');
      }
      let queue = await web.req<{ id: string; text: string }[]>(
        'GET',
        `${base()}/queue`,
      );
      assert.deepEqual(
        queue.map((q) => q.text),
        ['q1', 'q2', 'q3'],
      );
      await web.req('PUT', `${base()}/queue/${queue[1].id}`, {
        text: 'q2 edited',
      });
      await web.req('POST', `${base()}/queue/reorder`, {
        ids: [queue[2].id, queue[1].id, queue[0].id],
      });
      await web.req('DELETE', `${base()}/queue/${queue[0].id}`);
      queue = await web.req('GET', `${base()}/queue`);
      assert.deepEqual(
        queue.map((q) => q.text),
        ['q3', 'q2 edited'],
      );

      await waitFor(
        'queue drained',
        async () => {
          const texts = await userTexts();
          return (
            texts.includes('q2 edited') &&
            (await web.req<unknown[]>('GET', `${base()}/queue`)).length === 0
          );
        },
        30_000,
      );
      await waitIdle();
      const texts = await userTexts();
      assert.deepEqual(texts.slice(-3), [long, 'q3', 'q2 edited']);
    },
  );

  await step('steer goes into the running turn', async () => {
    await web.req('POST', `${base()}/prompt`, {
      text: `steer-me ${'y'.repeat(90)}`,
      mode: 'queue',
    });
    await waitFor(
      'busy',
      async () => (await web.req<Summary>('GET', base())).live?.busy,
    );
    const r = await web.req<{ delivered: string }>('POST', `${base()}/prompt`, {
      text: 'steered',
      mode: 'now',
    });
    assert.equal(r.delivered, 'steer');
    await waitFor(
      'steered reply',
      async () =>
        (await entriesOf()).some(
          (r) => text(r.entry.message?.content ?? '') === 'echo: steered',
        ),
      30_000,
    );
    await waitIdle();
  });

  await step('stop + clear aborts the run and empties the queue', async () => {
    await web.req('POST', `${base()}/prompt`, {
      text: `abort-me ${'z'.repeat(200)}`,
      mode: 'queue',
    });
    await waitFor(
      'busy',
      async () => (await web.req<Summary>('GET', base())).live?.busy,
    );
    await web.req('POST', `${base()}/prompt`, {
      text: 'never sent',
      mode: 'queue',
    });
    await web.req('POST', `${base()}/abort`, { clearQueue: true });
    await waitIdle();
    assert.equal(
      (await web.req<unknown[]>('GET', `${base()}/queue`)).length,
      0,
    );
    const assistants = (await entriesOf()).filter(
      (r) => r.entry.message?.role === 'assistant',
    );
    assert.equal(
      (assistants.at(-1)?.entry.message as { stopReason?: string }).stopReason,
      'aborted',
    );
    assert.ok(!(await userTexts()).includes('never sent'));
  });

  await step('models are listed from the host', async () => {
    const { models } = await web.req<{ models: { id: string }[] }>(
      'GET',
      `${base()}/models`,
    );
    assert.ok(models.some((m) => m.id === 'fake/echo'));
    await web.req('POST', `${base()}/model`, { model: 'fake/echo' });
  });

  await step('session title comes from the first prompt', async () => {
    const s = await web.req<Summary & { title: string }>('GET', base());
    assert.equal(s.title, 'hello there');
  });

  await step('retention validates input', async () => {
    await assert.rejects(
      web.req('PUT', '/api/settings/retention', { days: 0 }),
      /400/,
    );
    await web.req('PUT', '/api/settings/retention', { days: 30 });
    await web.req('PUT', '/api/settings/retention', { days: null });
    await assert.rejects(web.req('DELETE', base()), /409/);
  });

  await step('session goes offline when pi exits', async () => {
    pi?.stop();
    await waitFor('offline', async () => {
      const s = (await web.req<Summary[]>('GET', '/api/sessions')).find(
        (x) => x.id === session?.id,
      );
      return s && !s.connected && s.status === 'offline';
    });
  });

  await step('an offline mirror can be deleted', async () => {
    await web.req('DELETE', base());
    assert.ok(
      !(await web.req<Summary[]>('GET', '/api/sessions')).some(
        (s) => s.id === session?.id,
      ),
    );
  });
} finally {
  pi?.stop();
  server.proc.kill();
  llm.close();
}

if (failures.length > 0) {
  console.log(
    `\n${failures.length} failed. pi stderr:\n${pi?.stderr.slice(-3000)}\nserver log tail:\n${server.log().slice(-3000)}`,
  );
  process.exit(1);
}
console.log('\nall e2e steps passed');
