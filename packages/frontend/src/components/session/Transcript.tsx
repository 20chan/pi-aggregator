import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { activeBranch } from '#/lib/branch';
import type { EntryRow, PiMessage } from '#/lib/dtos';
import { EntryView, MessageView } from './EntryView';
import { PinnedPrompt } from './PinnedPrompt';
import type { SessionStream } from './useSessionStream';

/** Within this many px of the bottom, new output keeps the view pinned to the bottom. */
const STICKY_PX = 120;

export const entryAnchor = (entryId: string) => `entry-${entryId}`;

export function useActiveBranch(stream: SessionStream) {
  const leafId = stream.state?.leafId ?? null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: stream mutates; version marks changes
  return useMemo(
    () => activeBranch(stream.entries, leafId),
    [stream, stream.version, leafId],
  );
}

// The page itself scrolls; the sticky composer sits at its end, so scrolling the last entry into
// view would leave it hidden behind the composer.
const scrollToEnd = () =>
  window.scrollTo({ top: document.documentElement.scrollHeight });

export function Transcript({
  stream,
  branch,
}: {
  stream: SessionStream;
  branch: EntryRow[];
}) {
  const results = useMemo(() => {
    const map = new Map<string, PiMessage>();
    for (const row of branch) {
      const message = row.entry.message;
      if (message?.role === 'toolResult' && message.toolCallId) {
        map.set(message.toolCallId, message);
      }
    }
    return map;
  }, [branch]);

  const root = useRef<HTMLDivElement>(null);
  const sticky = useRef(true);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new session starts pinned to the end
  useEffect(() => {
    sticky.current = true;
  }, [stream]);
  useEffect(() => {
    const onScroll = () => {
      const el = document.documentElement;
      sticky.current =
        el.scrollHeight - el.scrollTop - el.clientHeight < STICKY_PX;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    // Images and highlighted code grow the page after the render that added them.
    const observer = new ResizeObserver(() => sticky.current && scrollToEnd());
    if (root.current) {
      observer.observe(root.current);
    }
    return () => {
      window.removeEventListener('scroll', onScroll);
      observer.disconnect();
    };
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll on every change
  useLayoutEffect(() => {
    if (sticky.current) {
      scrollToEnd();
    }
  }, [stream.version]);

  return (
    <div ref={root} className="min-w-0">
      <PinnedPrompt branch={branch} />
      {branch.length === 0 && !stream.streaming && (
        <div className="text-muted py-4">
          {stream.open ? 'No messages yet.' : 'Connecting…'}
        </div>
      )}
      {branch.map((row) => (
        <div
          key={row.entry.id}
          id={entryAnchor(row.entry.id)}
          className="scroll-mt-[calc(var(--header-height)+0.5rem)]"
        >
          <EntryView entry={row.entry} results={results} tools={stream.tools} />
        </div>
      ))}
      {stream.streaming && (
        <div className="opacity-80">
          <MessageView
            message={stream.streaming}
            results={results}
            tools={stream.tools}
          />
        </div>
      )}
    </div>
  );
}
