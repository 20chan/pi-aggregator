import { cn } from '@pi-aggregator/design';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { type Prompt, promptsOf } from '#/lib/branch';
import type { EntryRow } from '#/lib/dtos';
import { ContentBlocks } from './ContentBlocks';
import { entryAnchor } from './Transcript';

/** The prompt whose answer is on screen once the prompt itself has scrolled under the header. */
function usePinned(branch: EntryRow[]) {
  const prompts = useMemo(() => promptsOf(branch), [branch]);
  const [pinned, setPinned] = useState<Prompt | null>(null);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const headerBottom =
        document.querySelector('header')?.getBoundingClientRect().bottom ?? 0;
      let current: DOMRect | null = null;
      let prompt: Prompt | null = null;
      for (const p of prompts) {
        const rect = document
          .getElementById(entryAnchor(p.entryId))
          ?.getBoundingClientRect();
        if (rect && rect.top <= headerBottom) {
          current = rect;
          prompt = p;
        }
      }
      setPinned(current && current.bottom < headerBottom + 4 ? prompt : null);
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      cancelAnimationFrame(frame);
    };
  }, [prompts]);

  return pinned;
}

// Zero-height sticky wrapper with an absolute child: the pinned copy overlays the transcript, so
// showing, hiding or collapsing it never moves the content under it.
export function PinnedPrompt({ branch }: { branch: EntryRow[] }) {
  const prompt = usePinned(branch);
  const id = prompt?.entryId;
  const row = id ? branch.find((r) => r.entry.id === id) : undefined;
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const body = useRef<HTMLDivElement>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a different prompt starts collapsed
  useEffect(() => setExpanded(false), [id]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-measure when the pinned prompt changes
  useLayoutEffect(() => {
    const el = body.current;
    setOverflows(Boolean(el && el.scrollHeight > el.clientHeight + 1));
  }, [id, expanded]);

  if (!row?.entry.message) {
    return null;
  }
  return (
    <div className="sticky top-(--header-height) z-20 h-0">
      <div className="absolute inset-x-0 top-0 bg-bg shadow-[0_2px_6px_rgb(0_0_0/0.15)]">
        <button
          type="button"
          className="w-full text-left p-2 bg-fg/10 border-l-2 border-fg cursor-pointer"
          aria-expanded={expanded}
          title={expanded ? 'collapse' : 'expand'}
          onClick={() => setExpanded(!expanded)}
        >
          <div
            ref={body}
            className={cn(
              'relative',
              expanded
                ? 'max-h-[50dvh] overflow-y-auto'
                : 'max-h-[4.5rem] overflow-hidden',
              !expanded &&
                overflows &&
                'after:absolute after:inset-x-0 after:bottom-0 after:h-6 after:bg-linear-to-t after:from-[color-mix(in_srgb,var(--color-fg)_10%,var(--color-bg))]',
            )}
          >
            <span className="float-left mr-2 text-sm text-muted">
              #{prompt?.index}
            </span>
            <ContentBlocks content={row.entry.message.content} />
          </div>
          {overflows && !expanded && (
            <div className="text-xs text-muted">▾ more</div>
          )}
        </button>
      </div>
    </div>
  );
}
