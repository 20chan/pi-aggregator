import { open, readdir, stat } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import type {
  HostMessage,
  LiveState,
  PiEntry,
  SessionInfo,
} from '@pi-aggregator/protocol';
import { firstUserText } from './mirror.ts';
import { chunkEntries, sanitizeEntry } from './sanitize.ts';

const POLL_MS = 2000;
/** A child whose file changed this recently counts as running. */
const ACTIVE_MS = 20_000;
const FRAME_BYTES = 4 * 1024 * 1024;
const MAX_DEPTH = 8;

interface ChildFile {
  path: string;
  offset: number;
  partial: string;
  info: SessionInfo | null;
  /** Entries read so far (sanitized); resent minus `known` after every (re)connect. */
  entries: PiEntry[];
  sent: Set<string>;
  known: boolean;
  busy: boolean;
}

/**
 * pi-subagents children usually run without extensions, so the parent tails their session
 * files: by default `<parent session file without .jsonl>/<runId>/run-N/*.jsonl` (PLAN §2.2).
 * Children are read-only mirrors attached to the parent's connection.
 */
export class ChildTailer {
  private files = new Map<string, ChildFile>();
  /** child file path → its pi session id, to resolve nested parents. */
  private idsByPath = new Map<string, string>();
  private timer: NodeJS.Timeout | null = null;
  private polling = false;
  private readonly root: string;
  private readonly parentFile: string;
  private readonly parentId: string;
  private readonly send: (message: HostMessage) => void;

  constructor(
    parentFile: string,
    parentId: string,
    send: (message: HostMessage) => void,
  ) {
    this.parentFile = parentFile;
    this.root = parentFile.replace(/\.jsonl$/, '');
    this.parentId = parentId;
    this.send = send;
  }

  /** After every (re)connect: forget what was sent, re-read and re-announce everything. */
  start() {
    this.stop();
    this.files.clear();
    this.timer = setInterval(() => void this.poll(), POLL_MS);
    this.timer.unref();
    void this.poll();
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  owns(sessionId: string) {
    for (const file of this.files.values()) {
      if (file.info?.id === sessionId) {
        return file;
      }
    }
    return undefined;
  }

  onKnown(sessionId: string, entryIds: string[]) {
    const file = this.owns(sessionId);
    if (file) {
      file.sent = new Set(entryIds);
      file.known = true;
      this.flush(file);
    }
  }

  async poll() {
    if (this.polling) {
      return;
    }
    this.polling = true;
    try {
      for (const path of await findSessionFiles(this.root, MAX_DEPTH)) {
        await this.read(path);
      }
    } finally {
      this.polling = false;
    }
  }

  private async read(path: string) {
    let file = this.files.get(path);
    if (!file) {
      file = {
        path,
        offset: 0,
        partial: '',
        info: null,
        entries: [],
        sent: new Set(),
        known: false,
        busy: false,
      };
      this.files.set(path, file);
    }

    const info = await stat(path);
    const busy = Date.now() - info.mtimeMs < ACTIVE_MS;
    if (info.size > file.offset) {
      const handle = await open(path, 'r');
      try {
        const buffer = Buffer.alloc(info.size - file.offset);
        await handle.read(buffer, 0, buffer.length, file.offset);
        file.offset = info.size;
        this.parse(file, file.partial + buffer.toString('utf8'));
      } finally {
        await handle.close();
      }
    }

    if (file.info && busy !== file.busy) {
      file.busy = busy;
      this.sendState(file);
    }
    this.flush(file);
  }

  private parse(file: ChildFile, text: string) {
    const lines = text.split('\n');
    file.partial = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.trim()) {
        continue;
      }
      let record: PiEntry & { cwd?: string; parentSession?: string };
      try {
        record = JSON.parse(line);
      } catch {
        continue;
      }
      if (record.type === 'session') {
        this.idsByPath.set(file.path, record.id);
        file.info = {
          id: record.id,
          cwd: record.cwd ?? '',
          parentSessionId:
            (record.parentSession && this.parentOf(record.parentSession)) ??
            this.parentId,
          runId: relative(this.root, file.path).split(sep)[0],
          readOnly: true,
        };
        file.busy = true;
        this.send({
          type: 'session',
          session: file.info,
          state: this.state(file),
        });
        continue;
      }
      if (record.type === 'model_change' && file.info) {
        file.info.model = `${record.provider}/${record.modelId}`;
      }
      if (record.type === 'session_info' && file.info) {
        file.info.name = record.name as string | undefined;
      }
      if (record.type === 'message' && file.info && !file.info.title) {
        file.info.title = firstUserText(record.message);
      }
      file.entries.push(sanitizeEntry(record));
    }
  }

  private parentOf(parentSessionPath: string) {
    return parentSessionPath === this.parentFile
      ? this.parentId
      : this.idsByPath.get(parentSessionPath);
  }

  private flush(file: ChildFile) {
    if (!file.info || !file.known) {
      return;
    }
    const fresh = file.entries.filter((e) => !file.sent.has(e.id));
    if (fresh.length === 0) {
      return;
    }
    for (const chunk of chunkEntries(fresh, FRAME_BYTES)) {
      this.send({ type: 'entries', sessionId: file.info.id, entries: chunk });
    }
    for (const e of fresh) {
      file.sent.add(e.id);
    }
    this.sendState(file);
  }

  private sendState(file: ChildFile) {
    if (!file.info) {
      return;
    }
    this.send({
      type: 'state',
      sessionId: file.info.id,
      state: this.state(file),
      model: file.info.model,
      name: file.info.name,
      title: file.info.title,
    });
  }

  private state(file: ChildFile): LiveState {
    return { busy: file.busy, pending: false, waitingUi: null };
  }
}

/** All *.jsonl below root (missing root = none). */
export async function findSessionFiles(
  root: string,
  maxDepth: number,
): Promise<string[]> {
  const found: string[] = [];
  const walk = async (dir: string, depth: number) => {
    let entries: import('node:fs').Dirent[];
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const path = join(dir, entry.name);
      if (entry.isDirectory() && depth < maxDepth) {
        await walk(path, depth + 1);
      } else if (entry.isFile() && entry.name.endsWith('.jsonl')) {
        found.push(path);
      }
    }
  };
  await walk(root, 0);
  return found.sort();
}
