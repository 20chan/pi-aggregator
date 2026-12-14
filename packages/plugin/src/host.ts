#!/usr/bin/env node
import { open, readdir, readFile, stat } from 'node:fs/promises';
import { homedir, hostname } from 'node:os';
import { extname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  type ImportedSession,
  MAX_FRAME_BYTES,
  type PiEntry,
  type ResumableSession,
  type ServerMessage,
  type SpawnResult,
  type UiRequest,
  type UiResponse,
} from '@pi-aggregator/protocol';
import { agentDir, loadConfig } from './config.ts';
import { Connection } from './connection.ts';
import { firstUserText } from './mirror.ts';
import { RpcProcess, type RpcRecord } from './rpc.ts';
import { sanitizeEntry } from './sanitize.ts';

const USAGE = `usage: pi-agg host [-- <extra pi args>]

Keeps a connection to the aggregator so the web can start, resume and stop
headless pi sessions on this machine. Pair first with /agg login inside pi.
Env: PI_AGG_PI_BIN (default: pi).`;

const DIALOGS = new Set(['select', 'confirm', 'input', 'editor']);
const MAX_RESUMABLE = 200;
const SUMMARY_CHUNK = 64 * 1024;
const SUMMARY_SCAN_BYTES = 1024 * 1024;

interface Managed {
  rpc: RpcProcess;
  sessionId: string;
  sessionFile?: string;
  dialogs: Map<string, UiRequest>;
}

const pluginEntry = fileURLToPath(
  new URL(`./index${extname(fileURLToPath(import.meta.url))}`, import.meta.url),
);

class HostDaemon {
  private managed = new Set<Managed>();
  private connection: Connection;
  private readonly piBin: string;
  private readonly piArgs: string[];

  constructor(
    connection: (daemon: HostDaemon) => Connection,
    piArgs: string[],
  ) {
    this.piBin = process.env.PI_AGG_PI_BIN ?? 'pi';
    this.piArgs = piArgs;
    this.connection = connection(this);
  }

  start() {
    this.connection.start();
  }

  async shutdown() {
    this.connection.stop();
    await Promise.all([...this.managed].map((m) => m.rpc.stop()));
  }

  /** After a reconnect the server has forgotten open dialogs. */
  onWelcome() {
    for (const m of this.managed) {
      for (const request of m.dialogs.values()) {
        this.connection.send({
          type: 'ui_request',
          sessionId: m.sessionId,
          request,
        });
      }
    }
  }

  async onMessage(message: ServerMessage) {
    if (!('reqId' in message)) {
      return;
    }
    try {
      const data = await this.handle(message);
      this.connection.send({
        type: 'result',
        reqId: message.reqId,
        ok: true,
        data,
      });
    } catch (e) {
      this.connection.send({
        type: 'result',
        reqId: message.reqId,
        ok: false,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }

  private async handle(message: ServerMessage): Promise<unknown> {
    switch (message.type) {
      case 'listResumable':
        return await this.listResumable();
      case 'readSession':
        return await readSession(this.sessionFile(message.file));
      case 'spawn':
        return await this.spawn(message.cwd, message.sessionFile);
      case 'stop': {
        const m = this.find(message.sessionId);
        this.managed.delete(m);
        await m.rpc.stop();
        return null;
      }
      case 'fork': {
        const m = this.find(message.sessionId);
        const result = await m.rpc.request<{
          text?: string;
          cancelled: boolean;
        }>({
          type: 'fork',
          entryId: message.entryId,
        });
        if (result.cancelled) {
          throw new Error('an extension cancelled the fork');
        }
        await this.refresh(m);
        return {
          sessionId: m.sessionId,
          text: result.text,
        } satisfies SpawnResult;
      }
      case 'ui_response': {
        const m = this.find(message.sessionId);
        if (!m.dialogs.delete(message.requestId)) {
          throw new Error('dialog already closed');
        }
        m.rpc.write({
          type: 'extension_ui_response',
          id: message.requestId,
          ...toRpc(message.response),
        });
        this.connection.send({
          type: 'ui_closed',
          sessionId: m.sessionId,
          requestId: message.requestId,
        });
        return null;
      }
      default:
        throw new Error(
          `this pi-agg host predates "${message.type}"; restart it to load the update`,
        );
    }
  }

  private find(sessionId: string) {
    for (const m of this.managed) {
      if (m.sessionId === sessionId) {
        return m;
      }
    }
    throw new Error('session is not managed by this daemon');
  }

  private async spawn(
    cwdInput: string,
    sessionFile?: string,
  ): Promise<SpawnResult> {
    const cwd = resolve(
      cwdInput.startsWith('~/') ? join(homedir(), cwdInput.slice(2)) : cwdInput,
    );
    if (!(await stat(cwd).catch(() => null))?.isDirectory()) {
      throw new Error(`${cwdInput} is not a directory on ${hostname()}`);
    }
    if (sessionFile) {
      if (!isAbsolute(sessionFile) || !sessionFile.endsWith('.jsonl')) {
        throw new Error('sessionFile must be an absolute .jsonl path');
      }
      for (const m of this.managed) {
        if (m.sessionFile === sessionFile) {
          return { sessionId: m.sessionId };
        }
      }
    }

    const rpc = new RpcProcess(
      this.piBin,
      [
        '-e',
        pluginEntry,
        ...(sessionFile ? ['--session', sessionFile] : []),
        ...this.piArgs,
      ],
      {
        cwd,
        env: {
          ...process.env,
          PI_AGG_DAEMON: this.connection.processId,
          PI_AGG_PLUGIN: pluginEntry,
        },
      },
    );
    const m: Managed = { rpc, sessionId: '', dialogs: new Map() };
    rpc.onRecord = (record) => this.onRecord(m, record);
    void rpc.exited.then(() => {
      this.managed.delete(m);
      for (const requestId of m.dialogs.keys()) {
        this.connection.send({
          type: 'ui_closed',
          sessionId: m.sessionId,
          requestId,
        });
      }
    });

    try {
      await this.refresh(m);
    } catch (e) {
      rpc.proc.kill('SIGTERM');
      throw e;
    }
    this.managed.add(m);
    for (const request of m.dialogs.values()) {
      this.connection.send({
        type: 'ui_request',
        sessionId: m.sessionId,
        request,
      });
    }
    return { sessionId: m.sessionId };
  }

  /** The session id changes on fork; re-read it from pi. */
  private async refresh(m: Managed) {
    const state = await m.rpc.request<{
      sessionId: string;
      sessionFile?: string;
    }>({ type: 'get_state' }, 60_000);
    m.sessionId = state.sessionId;
    m.sessionFile = state.sessionFile;
  }

  private onRecord(m: Managed, record: RpcRecord) {
    if (
      record.type !== 'extension_ui_request' ||
      !DIALOGS.has(String(record.method))
    ) {
      return;
    }
    const request: UiRequest = {
      id: String(record.id),
      method: record.method as UiRequest['method'],
      title: record.title as string | undefined,
      message: record.message as string | undefined,
      options: record.options as string[] | undefined,
      placeholder: record.placeholder as string | undefined,
      prefill: record.prefill as string | undefined,
    };
    m.dialogs.set(request.id, request);
    if (typeof record.timeout === 'number') {
      // pi resolves timed-out dialogs itself without telling the client.
      setTimeout(() => {
        if (m.dialogs.delete(request.id)) {
          this.connection.send({
            type: 'ui_closed',
            sessionId: m.sessionId,
            requestId: request.id,
          });
        }
      }, record.timeout);
    }
    if (m.sessionId) {
      this.connection.send({
        type: 'ui_request',
        sessionId: m.sessionId,
        request,
      });
    }
  }

  private async listResumable(): Promise<ResumableSession[]> {
    const running = new Set([...this.managed].map((m) => m.sessionFile));
    const root = join(agentDir(), 'sessions');
    const files: { file: string; mtime: number }[] = [];
    for (const dir of await readdir(root).catch(() => [])) {
      for (const name of await readdir(join(root, dir)).catch(() => [])) {
        const file = join(root, dir, name);
        if (name.endsWith('.jsonl') && !running.has(file)) {
          const info = await stat(file).catch(() => null);
          if (info?.isFile()) {
            files.push({ file, mtime: info.mtimeMs });
          }
        }
      }
    }
    files.sort((a, b) => b.mtime - a.mtime);

    const result: ResumableSession[] = [];
    for (const { file, mtime } of files.slice(0, MAX_RESUMABLE)) {
      const summary = await readSummary(file);
      if (summary) {
        result.push({
          file,
          ...summary,
          modifiedAt: new Date(mtime).toISOString(),
        });
      }
    }
    return result;
  }

  /** Only pi's own top-level session files; the web must not pick arbitrary files to read. */
  private sessionFile(file: string) {
    const root = join(agentDir(), 'sessions');
    const path = resolve(file);
    if (!path.startsWith(`${root}/`) || !path.endsWith('.jsonl')) {
      throw new Error('not a pi session file');
    }
    return path;
  }
}

/** Header, plus the first user message, which comes after the (large) system message. */
async function readSummary(file: string) {
  const handle = await open(file, 'r');
  try {
    let text = '';
    let header: { id: string; cwd: string } | null = null;
    for (let offset = 0; offset < SUMMARY_SCAN_BYTES; offset += SUMMARY_CHUNK) {
      const buffer = Buffer.alloc(SUMMARY_CHUNK);
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, offset);
      text += buffer.subarray(0, bytesRead).toString('utf8');
      const lines = text.split('\n');
      text = bytesRead < SUMMARY_CHUNK ? '' : (lines.pop() ?? '');
      for (const line of lines) {
        const record = parseLine(line);
        if (!header) {
          if (record?.type !== 'session' || typeof record.id !== 'string') {
            return null;
          }
          header = { id: record.id, cwd: String(record.cwd ?? '') };
          continue;
        }
        const title =
          record?.type === 'message'
            ? firstUserText(record.message)
            : undefined;
        if (title) {
          return { ...header, title };
        }
      }
      if (bytesRead < SUMMARY_CHUNK) {
        break;
      }
    }
    return header;
  } finally {
    await handle.close();
  }
}

async function readSession(file: string): Promise<ImportedSession> {
  const lines = (await readFile(file, 'utf8')).split('\n');
  const header = parseLine(lines[0] ?? '');
  if (header?.type !== 'session' || typeof header.id !== 'string') {
    throw new Error('not a pi session file');
  }
  const session: ImportedSession['session'] = {
    id: header.id,
    cwd: String(header.cwd ?? ''),
  };
  const entries: PiEntry[] = [];
  for (const line of lines.slice(1)) {
    const record = parseLine(line) as PiEntry | null;
    if (!record || typeof record.id !== 'string') {
      continue;
    }
    if (record.type === 'model_change') {
      session.model = `${record.provider}/${record.modelId}`;
    } else if (record.type === 'thinking_level_change') {
      session.thinking = String(record.thinkingLevel);
    } else if (record.type === 'session_info') {
      session.name = (record.name as string | undefined) || undefined;
    }
    session.title ??=
      record.type === 'message' ? firstUserText(record.message) : undefined;
    entries.push(sanitizeEntry(record));
  }
  // pi's leaf after loading a file is its last entry.
  session.leafId = entries.at(-1)?.id ?? null;
  const result = { session, entries };
  if (JSON.stringify(result).length > MAX_FRAME_BYTES - 64 * 1024) {
    throw new Error('session is too large to import; resume it instead');
  }
  return result;
}

function parseLine(line: string): Record<string, unknown> | null {
  try {
    return line.trim() ? JSON.parse(line) : null;
  } catch {
    return null;
  }
}

function toRpc(response: UiResponse) {
  if ('cancelled' in response) {
    return { cancelled: true };
  }
  return 'confirmed' in response
    ? { confirmed: response.confirmed }
    : { value: response.value };
}

async function main(argv: string[]) {
  const [command, ...rest] = argv;
  if (command !== 'host') {
    console.log(USAGE);
    process.exit(command === undefined || command === '--help' ? 0 : 1);
  }
  const piArgs = rest[0] === '--' ? rest.slice(1) : rest;
  const config = await loadConfig();
  if (!config) {
    console.error(
      'Not paired: run /agg login <url> inside pi on this machine first.',
    );
    process.exit(1);
  }

  const daemon = new HostDaemon(
    (d) =>
      new Connection({
        config,
        piVersion: 'daemon',
        daemon: true,
        onWelcome: () => d.onWelcome(),
        onMessage: (m) => void d.onMessage(m),
        onStatus: (status) => {
          console.log(`[pi-agg] ${config.url}: ${status}`);
          if (status === 'unauthorized') {
            console.error(
              '[pi-agg] host token rejected (revoked?). Run /agg login again.',
            );
            process.exit(2);
          }
        },
      }),
    piArgs,
  );
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(
      signal,
      () => void daemon.shutdown().then(() => process.exit(0)),
    );
  }
  daemon.start();
}

await main(process.argv.slice(2));
