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

export interface Prompt {
  entryId: string;
  index: number;
  text: string;
  startedAt: string;
  /** Timestamp of the last entry before the next prompt: when this run's work ended. */
  endedAt: string;
}

function promptText(content: unknown): string {
  if (typeof content === 'string') {
    return content.replace(/\s+/g, ' ').trim();
  }
  const blocks = Array.isArray(content)
    ? (content as { type: string; text?: string }[])
    : [];
  const text = blocks
    .filter((b) => b.type === 'text')
    .map((b) => b.text ?? '')
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text || (blocks.some((b) => b.type === 'image') ? '[image]' : '');
}

export function promptsOf(branch: EntryRow[]): Prompt[] {
  const prompts: Prompt[] = [];
  for (const { entry } of branch) {
    if (entry.message?.role === 'user') {
      prompts.push({
        entryId: entry.id,
        index: prompts.length + 1,
        text: promptText(entry.message.content),
        startedAt: entry.timestamp,
        endedAt: entry.timestamp,
      });
    } else if (prompts.length > 0 && entry.timestamp) {
      (prompts.at(-1) as Prompt).endedAt = entry.timestamp;
    }
  }
  return prompts;
}
