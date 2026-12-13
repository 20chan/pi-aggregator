import type { EntryRow } from './dtos/session.ts';

/** Walks parent links up from `from`; stops on missing parents (not mirrored yet) or cycles. */
function chain(entries: Map<string, EntryRow>, from: EntryRow): EntryRow[] {
  const path: EntryRow[] = [];
  const seen = new Set<string>();
  for (
    let current: EntryRow | undefined = from;
    current && !seen.has(current.entry.id);
    current = current.entry.parentId
      ? entries.get(current.entry.parentId)
      : undefined
  ) {
    seen.add(current.entry.id);
    path.push(current);
  }
  return path.reverse();
}

/**
 * The entries on the session's current branch, root first.
 * The reported leaf can lag behind freshly streamed entries, so the newest entry wins when it
 * descends from the leaf; otherwise (the user navigated back in /tree) the leaf wins.
 */
export function activeBranch(
  entries: Map<string, EntryRow>,
  leafId: string | null,
): EntryRow[] {
  let newest: EntryRow | undefined;
  for (const row of entries.values()) {
    if (!newest || row.seq > newest.seq) {
      newest = row;
    }
  }
  if (!newest) {
    return [];
  }

  const leaf = leafId ? entries.get(leafId) : undefined;
  const fromNewest = chain(entries, newest);
  if (!leaf || fromNewest.includes(leaf)) {
    return fromNewest;
  }
  return chain(entries, leaf);
}
