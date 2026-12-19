import { chmod, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

export interface Config {
  /** Aggregator origin, e.g. https://pimux.example.com */
  url: string;
  hostId: string;
  hostName: string;
  /** Host token; only its hash is on the server. */
  token: string;
}

// Same rule as pi's getAgentDir(); reimplemented so the daemon runs without pi's package.
export function agentDir() {
  const dir = process.env.PI_CODING_AGENT_DIR;
  if (!dir) {
    return join(homedir(), '.pi', 'agent');
  }
  return dir.startsWith('~/') ? join(homedir(), dir.slice(2)) : dir;
}

export const configPath = () => join(agentDir(), 'aggregator.json');

export async function loadConfig(): Promise<Config | null> {
  try {
    return JSON.parse(await readFile(configPath(), 'utf8')) as Config;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') {
      return null;
    }
    throw e;
  }
}

export async function saveConfig(config: Config) {
  const path = configPath();
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(config, null, 2)}\n`, {
    mode: 0o600,
  });
  await chmod(path, 0o600);
}

export async function deleteConfig() {
  await rm(configPath(), { force: true });
}

/** Exchanges a one-time pairing code (shown on the web /hosts page) for a host token. */
export async function pair(
  url: string,
  code: string,
  hostName: string,
): Promise<Config> {
  const origin = new URL(url).origin;
  const resp = await fetch(`${origin}/api/hosts/pair`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'pi-aggregator',
    },
    body: JSON.stringify({ code, hostName }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await resp.json().catch(() => null)) as {
    hostId?: string;
    hostName?: string;
    token?: string;
    error?: string;
  } | null;
  if (!resp.ok || !body?.token || !body.hostId) {
    throw new Error(body?.error ?? `pairing failed: ${resp.status}`);
  }

  return {
    url: origin,
    hostId: body.hostId,
    hostName: body.hostName ?? hostName,
    token: body.token,
  };
}
