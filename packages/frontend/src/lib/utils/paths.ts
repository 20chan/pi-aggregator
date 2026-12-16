/**
 * "~/repo/app" for a path under a home directory (/home/<user>, /Users/<user>, /root). The host
 * daemon expands "~" again, so these can go back into "new session".
 */
export function homePath(path: string): string {
  return path.replace(/^(\/home\/[^/]+|\/Users\/[^/]+|\/root)(?=\/|$)/, '~');
}

/** Last two segments of a cwd: enough to recognize a project on a phone. */
export function shortPath(path: string): string {
  const home = homePath(path);
  const parts = home.split('/').filter(Boolean);
  return parts.length <= 2 ? home : `…/${parts.slice(-2).join('/')}`;
}
