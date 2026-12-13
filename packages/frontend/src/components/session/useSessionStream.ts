import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { api, fetchMe, sessionPath } from '#/lib/api';
import type {
  EntryRow,
  PiMessage,
  QueueItem,
  SessionState,
  ToolProgress,
} from '#/lib/dtos';

/**
 * Live state of one transcript, fed by the session SSE stream. Mutable on purpose: the initial
 * backlog can be thousands of events, so changes are batched to one render per animation frame.
 */
export class SessionStream {
  entries = new Map<string, EntryRow>();
  state: SessionState | null = null;
  streaming: PiMessage | null = null;
  /** Running tool calls by toolCallId (cleared when their result entry arrives). */
  tools = new Map<string, ToolProgress>();
  queue: QueueItem[] = [];
  open = false;
  version = 0;
  lastSeq = 0;

  private listeners = new Set<() => void>();
  private frame = 0;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getVersion = () => this.version;

  changed() {
    if (this.frame) {
      return;
    }
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.version++;
      for (const listener of this.listeners) {
        listener();
      }
    });
  }

  onEntry(row: EntryRow) {
    this.entries.set(row.entry.id, row);
    this.lastSeq = Math.max(this.lastSeq, row.seq);
    const message = row.entry.message;
    if (message?.role === 'toolResult' && message.toolCallId) {
      this.tools.delete(message.toolCallId);
    }
    this.changed();
  }

  onDelta(delta: { message?: PiMessage | null; tool?: ToolProgress }) {
    if ('message' in delta) {
      this.streaming = delta.message ?? null;
    }
    if (delta.tool) {
      const previous = this.tools.get(delta.tool.toolCallId);
      this.tools.set(delta.tool.toolCallId, { ...previous, ...delta.tool });
    }
    this.changed();
  }

  onState(state: SessionState) {
    this.state = state;
    if (!state.live?.busy) {
      this.streaming = null;
    }
    this.changed();
  }
}

export function useSessionStream(hostId: string, sessionId: string) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: one stream per session
  const stream = useMemo(() => new SessionStream(), [hostId, sessionId]);

  useEffect(() => {
    let source: EventSource | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let closed = false;

    const connect = () => {
      if (closed) {
        return;
      }
      // EventSource resumes with Last-Event-ID itself; ?after= covers a fresh EventSource.
      source = new EventSource(
        `${sessionPath(hostId, sessionId)}/events?after=${stream.lastSeq}`,
      );
      source.onopen = () => {
        stream.open = true;
        stream.changed();
      };
      source.addEventListener('entry', (e) =>
        stream.onEntry(JSON.parse(e.data)),
      );
      source.addEventListener('delta', (e) =>
        stream.onDelta(JSON.parse(e.data)),
      );
      source.addEventListener('state', (e) =>
        stream.onState(JSON.parse(e.data)),
      );
      source.addEventListener('queue', (e) => {
        stream.queue = JSON.parse(e.data);
        stream.changed();
      });
      source.onerror = () => {
        stream.open = false;
        stream.changed();
        // A non-200 answer (e.g. 401) closes EventSource for good: check auth, then retry.
        if (source?.readyState === EventSource.CLOSED && !closed) {
          void fetchMe().catch(() => {});
          retry = setTimeout(connect, 3000);
        }
      };
    };
    // Backlog over plain GET first: the service worker caches it, so the transcript reads offline.
    void api<EntryRow[]>(`${sessionPath(hostId, sessionId)}/entries`)
      .then((rows) => {
        for (const row of rows) {
          stream.onEntry(row);
        }
      })
      .catch(() => {})
      .finally(connect);

    return () => {
      closed = true;
      clearTimeout(retry);
      source?.close();
    };
  }, [stream, hostId, sessionId]);

  useSyncExternalStore(stream.subscribe, stream.getVersion);
  return stream;
}
