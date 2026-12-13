import type { PiEntry } from '@pi-aggregator/protocol';

/**
 * System messages carry the whole system prompt and every tool declaration (tens of KB each).
 * The web never shows them, so only a stub keeps the tree intact.
 */
export function sanitizeEntry(entry: PiEntry): PiEntry {
  if (entry.type === 'message') {
    const message = entry.message as { role?: string; timestamp?: number };
    if (message?.role === 'system') {
      return {
        ...entry,
        message: { role: 'system', content: '', timestamp: message.timestamp },
      };
    }
  }
  if (entry.type === 'compaction' && 'systemMessage' in entry) {
    const { systemMessage: _, ...rest } = entry;
    return rest as PiEntry;
  }
  return entry;
}

/** Splits entries into frames of roughly `maxBytes` of JSON (a single huge entry gets its own frame). */
export function chunkEntries(
  entries: PiEntry[],
  maxBytes: number,
): PiEntry[][] {
  const chunks: PiEntry[][] = [];
  let current: PiEntry[] = [];
  let size = 0;
  for (const entry of entries) {
    const entrySize = JSON.stringify(entry).length;
    if (current.length > 0 && size + entrySize > maxBytes) {
      chunks.push(current);
      current = [];
      size = 0;
    }
    current.push(entry);
    size += entrySize;
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks;
}

/** Streaming previews don't need image bytes; the persisted entry carries them. */
export function stripImages(message: unknown): unknown {
  const m = message as { content?: unknown };
  if (!m || !Array.isArray(m.content)) {
    return message;
  }
  return {
    ...m,
    content: m.content.map((block: { type?: string }) =>
      block?.type === 'image' ? { ...block, data: '' } : block,
    ),
  };
}

/** Last `max` characters of a running tool's text output. */
export function toolText(
  partialResult: unknown,
  max = 8000,
): string | undefined {
  const content = (
    partialResult as { content?: { type: string; text?: string }[] }
  )?.content;
  if (!Array.isArray(content)) {
    return undefined;
  }
  const text = content
    .filter((c) => c.type === 'text')
    .map((c) => c.text ?? '')
    .join('');
  return text.length > max ? `…${text.slice(-max)}` : text;
}
