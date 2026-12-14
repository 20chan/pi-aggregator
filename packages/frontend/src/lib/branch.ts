import type { EntryRow } from './dtos/session.ts';

/**
 * Walks parent links up from `from`. A parent that isn't loaded yet is a gap (the session loads in
 * pages): the walk continues at the newest loaded entry before it. Stops at the root or a cycle.
 */
function chain(entries: Map<string, EntryRow>, from: EntryRow): EntryRow[] {
  const bySeq = [...entries.values()].sort((a, b) => a.seq - b.seq);
  const newestBefore = (seq: number) => {
    let lo = 0;
    let hi = bySeq.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (bySeq[mid].seq < seq) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }
    return bySeq[lo - 1];
  };
  const path: EntryRow[] = [];
  const seen = new Set<string>();
  for (
    let current: EntryRow | undefined = from;
    current && !seen.has(current.entry.id);
  ) {
    seen.add(current.entry.id);
    path.push(current);
    const parentId: string | null = current.entry.parentId;
    current = parentId
      ? (entries.get(parentId) ?? newestBefore(current.seq))
      : undefined;
  }
  return path.reverse();
}

/** Where the loaded entries have a hole: `branch[i]` doesn't follow `branch[i - 1]`. */
export const gapBefore = (branch: EntryRow[], i: number) =>
  i > 0 &&
  branch[i].entry.parentId !== null &&
  branch[i].entry.parentId !== branch[i - 1].entry.id;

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
  /** Timestamp of the last entry before the next prompt: when this run's work ended. Null until loaded. */
  endedAt: string | null;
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

/**
 * Prompts of the whole session: the loaded part from the active branch, older ones from the prompt
 * index (`seq` below what's loaded; the branch is unknown there, so every older prompt is listed).
 */
export function allPrompts(
  branch: EntryRow[],
  index: Iterable<EntryRow>,
  oldestSeq: number,
): Prompt[] {
  const older = [...index]
    .filter((r) => r.seq < oldestSeq && r.entry.message?.role === 'user')
    .sort((a, b) => a.seq - b.seq)
    .map(
      (r): Prompt => ({
        entryId: r.entry.id,
        index: 0,
        text: promptText(r.entry.message?.content),
        startedAt: r.entry.timestamp,
        endedAt: null,
      }),
    );
  return [...older, ...promptsOf(branch)].map((p, i) => ({
    ...p,
    index: i + 1,
  }));
}
