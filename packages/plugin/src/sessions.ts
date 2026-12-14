import { accessSync, constants, createReadStream, statSync } from 'node:fs';
import { readdir, readFile, readlink } from 'node:fs/promises';
import { basename, delimiter, join, sep } from 'node:path';
import {
  type ImportedSession,
  MAX_FRAME_BYTES,
  type PiEntry,
  type ResumableSession,
} from '@pi-aggregator/protocol';
import { firstUserText } from './mirror.ts';
import { sanitizeEntry } from './sanitize.ts';

/**
 * The first `pi` on PATH outside node_modules. Run through pnpm, PATH starts with this repo's
 * node_modules/.bin, whose pi is the dev dependency: a different version from the user's install,
 * which their extensions may not work with.
 */
export function findPi(
  pathEnv: string,
  isExecutable = (file: string) => {
    try {
      accessSync(file, constants.X_OK);
      return statSync(file).isFile();
    } catch {
      return false;
    }
  },
) {
  for (const dir of pathEnv.split(delimiter)) {
    if (
      dir &&
      !dir.split(sep).includes('node_modules') &&
      isExecutable(join(dir, 'pi'))
    ) {
      return join(dir, 'pi');
    }
  }
  return 'pi';
}

export type Scan = Omit<ResumableSession, 'file' | 'modifiedAt'>;

/** One pass over a session file: header, first prompt as title, prompt count. */
export async function scanSession(file: string): Promise<Scan | null> {
  let scan: Scan | null = null;
  let valid = true;
  let rest = '';
  const onLine = (line: string) => {
    if (!scan) {
      const header = parseLine(line);
      if (header?.type !== 'session' || typeof header.id !== 'string') {
        valid = false;
        return;
      }
      scan = {
        id: header.id,
        cwd: String(header.cwd ?? ''),
        createdAt:
          typeof header.timestamp === 'string' ? header.timestamp : undefined,
        prompts: 0,
      };
      return;
    }
    // Only parse lines that can be a user message; most lines are big tool results.
    if (!line.includes('"user"')) {
      return;
    }
    const record = parseLine(line);
    const text =
      record?.type === 'message' ? firstUserText(record.message) : undefined;
    if (
      text !== undefined ||
      (record?.message as { role?: string })?.role === 'user'
    ) {
      scan.prompts++;
      scan.title ??= text;
    }
  };
  for await (const chunk of createReadStream(file, { encoding: 'utf8' })) {
    const lines = (rest + chunk).split('\n');
    rest = lines.pop() ?? '';
    for (const line of lines) {
      onLine(line);
      if (!valid) {
        return null;
      }
    }
  }
  if (rest) {
    onLine(rest);
  }
  return valid ? scan : null;
}

export async function readSession(file: string): Promise<ImportedSession> {
  const lines = (await readFile(file, 'utf8')).split('\n');
  const header = parseLine(lines[0] ?? '');
  if (header?.type !== 'session' || typeof header.id !== 'string') {
    throw new Error('not a pi session file');
  }
  const session: ImportedSession['session'] = {
    id: header.id,
    cwd: String(header.cwd ?? ''),
    createdAt:
      typeof header.timestamp === 'string' ? header.timestamp : undefined,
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

/**
 * pi processes not started by this daemon whose working directory is `cwd` (pi sets its process title
 * to "pi"). Linux only; elsewhere there's no check. pi keeps no session file open, so this is a guess.
 */
export async function piProcessesIn(
  cwd: string,
  exclude: Set<number | undefined>,
) {
  if (process.platform !== 'linux') {
    return [];
  }
  const found: number[] = [];
  for (const name of await readdir('/proc').catch(() => [])) {
    const pid = Number(name);
    if (!Number.isInteger(pid) || exclude.has(pid) || pid === process.pid) {
      continue;
    }
    try {
      const argv0 = (await readFile(`/proc/${pid}/cmdline`, 'utf8'))
        .split('\0')[0]
        .trim();
      if (
        basename(argv0) === 'pi' &&
        (await readlink(`/proc/${pid}/cwd`)) === cwd
      ) {
        found.push(pid);
      }
    } catch {
      // gone, or not ours to inspect
    }
  }
  return found;
}
