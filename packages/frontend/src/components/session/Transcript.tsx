import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { activeBranch } from '#/lib/branch';
import type { PiMessage } from '#/lib/dtos';
import { EntryView, MessageView } from './EntryView';
import type { SessionStream } from './useSessionStream';

/** Within this many px of the bottom, new output keeps the view pinned to the bottom. */
const STICKY_PX = 120;

export function Transcript({ stream }: { stream: SessionStream }) {
  const { version } = stream;
  const leafId = stream.state?.leafId ?? null;

  // biome-ignore lint/correctness/useExhaustiveDependencies: stream mutates; version marks changes
  const branch = useMemo(
    () => activeBranch(stream.entries, leafId),
    [stream, version, leafId],
  );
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

  const bottom = useRef<HTMLDivElement>(null);
  const sticky = useRef(true);
  useEffect(() => {
    const onScroll = () => {
      const el = document.scrollingElement ?? document.documentElement;
      sticky.current =
        el.scrollHeight - el.scrollTop - el.clientHeight < STICKY_PX;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll on every change
  useLayoutEffect(() => {
    if (sticky.current) {
      bottom.current?.scrollIntoView({ block: 'end' });
    }
  }, [version]);

  if (branch.length === 0 && !stream.streaming) {
    return (
      <div className="text-muted py-4">
        {stream.open ? 'No messages yet.' : 'Connecting…'}
      </div>
    );
  }

  return (
    <div className="min-w-0">
      {branch.map((row) => (
        <EntryView
          key={row.entry.id}
          entry={row.entry}
          results={results}
          tools={stream.tools}
        />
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
      <div ref={bottom} />
    </div>
  );
}
