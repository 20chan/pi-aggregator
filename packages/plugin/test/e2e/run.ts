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

  await step('session goes offline when pi exits', async () => {
    pi?.stop();
    await waitFor('offline', async () => {
      const s = (await web.req<Summary[]>('GET', '/api/sessions')).find(
        (x) => x.id === session?.id,
      );
      return s && !s.connected && s.status === 'offline';
    });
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
