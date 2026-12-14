import { useEffect, useRef } from 'react';
import type { SessionStream } from './useSessionStream';

/** Messages between two loaded parts of the session; fills in as the reader comes near. */
export function GapLoader({
  stream,
  after,
  before,
}: {
  stream: SessionStream;
  after: number;
  before: number;
}) {
  const element = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = element.current;
    if (!el) {
      return;
    }
    const observer = new IntersectionObserver(
      ([e]) => {
        if (e?.isIntersecting) {
          // Fill from the side the reader is on, so what loads is what they scroll into next.
          const below = el.getBoundingClientRect().top > window.innerHeight / 2;
          void stream.loadGap(after, before, below);
        }
      },
      { rootMargin: '1200px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [stream, after, before]);

  return (
    <div
      ref={element}
      className="my-2 py-3 text-center text-sm text-muted border-y border-dashed border-muted/50"
    >
      loading messages…
    </div>
  );
}
