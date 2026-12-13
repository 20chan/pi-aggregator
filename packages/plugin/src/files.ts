import { readFile, stat } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { MAX_READ_FILE_BYTES } from '@pi-aggregator/protocol';

const MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.json': 'application/json',
  '.html': 'text/html',
  '.md': 'text/markdown',
  '.txt': 'text/plain',
  '.csv': 'text/csv',
};

/**
 * A file the web asked for (owner only, enforced by the server). Relative paths resolve against the
 * session cwd. The owner can already run any command through a prompt, so paths are not sandboxed.
 */
export async function readFileContent(cwd: string, path: string) {
  const full = resolve(
    cwd,
    path.startsWith('~/') ? `${process.env.HOME}/${path.slice(2)}` : path,
  );
  const info = await stat(full);
  if (!info.isFile()) {
    throw new Error(`${path} is not a file`);
  }
  if (info.size > MAX_READ_FILE_BYTES) {
    throw new Error(`${path} is larger than ${MAX_READ_FILE_BYTES} bytes`);
  }
  const data = await readFile(full);
  return {
    name: full.split('/').pop(),
    mimeType: MIME[extname(full).toLowerCase()] ?? 'application/octet-stream',
    data: data.toString('base64'),
  };
}
