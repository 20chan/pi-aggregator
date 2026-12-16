import { cn } from '@pi-aggregator/design';
import { useEffect, useRef, useState } from 'react';
import type { Prompt } from '#/lib/branch';
import { formatDateShortTime, formatDuration } from '#/lib/utils';
import { entryAnchor, viewTop } from './Transcript';

/**
 * The prompt being read: the last one whose start passed just under the header. At the end of the
 * page later prompts can't scroll that far up, so there the picked (or last visible) prompt wins.
 */
function useCurrentPrompt(
  prompts: Prompt[],
  load?: (entryId: string) => Promise<void>,
) {
  const [current, setCurrent] = useState<string | null>(null);
  const picked = useRef<string | null>(null);
  const update = useRef(() => {});
  update.current = () => {
    const headerBottom = viewTop();
    const tops = prompts.map((p) => ({
      id: p.entryId,
      top:
        document.getElementById(entryAnchor(p.entryId))?.getBoundingClientRect()
          .top ?? Number.POSITIVE_INFINITY,
    }));
    let found = tops[0]?.id ?? null;
    for (const t of tops) {
      if (t.top <= headerBottom + 24) {
        found = t.id;
      }
    }
    const el = document.documentElement;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 2) {
      const visible = tops.filter(
        (t) => t.top >= headerBottom - 2 && t.top < window.innerHeight,
      );
      found =
        visible.find((t) => t.id === picked.current)?.id ??
        visible.at(-1)?.id ??
        found;
    }
    setCurrent(found);
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: recompute when prompts change; update reads them via the ref
  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        update.current();
      });
    };
    update.current();
    window.addEventListener('scroll', onScroll, { passive: true });
    // Entries render (and images load) after the list: without a scroll event the pick would be stale.
    const resized = new ResizeObserver(onScroll);
    resized.observe(document.body);
    return () => {
      window.removeEventListener('scroll', onScroll);
      resized.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [prompts]);

  const pick = async (entryId: string) => {
    picked.current = entryId;
    const element = () => document.getElementById(entryAnchor(entryId));
    if (!element()) {
      await load?.(entryId);
      // The loaded page renders over the next frames.
      for (let i = 0; i < 120 && !element(); i++) {
        await new Promise((r) => requestAnimationFrame(r));
      }
    }
    element()?.scrollIntoView({ block: 'start' });
    update.current();
  };
  return [current, pick] as const;
}

export interface PromptListProps {
  prompts: Prompt[];
  /** The last prompt's run is still going. */
  busy: boolean;
  onPick?: () => void;
  /** Loads an earlier prompt that isn't on the page yet. */
  load?: (entryId: string) => Promise<void>;
}

/** The nearest ancestor that scrolls: the side panel or the drawer, not the page. */
function scrollParent(el: HTMLElement) {
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(p).overflowY)) {
      return p;
    }
  }
  return null;
}

export function PromptList({ prompts, busy, onPick, load }: PromptListProps) {
  const [current, pick] = useCurrentPrompt(prompts, load);
  const list = useRef<HTMLOListElement>(null);

  // Keeps the current prompt in view. A far jump (opening a session, or earlier prompts arriving
  // from the index and pushing it down) centers it; reading along scrolls only as far as needed.
  const place = useRef(() => {});
  place.current = () => {
    const item = list.current?.querySelector<HTMLElement>('[aria-current]');
    const pane = item && scrollParent(item);
    if (!item || !pane) {
      return;
    }
    const itemBox = item.getBoundingClientRect();
    const paneBox = pane.getBoundingClientRect();
    const above = paneBox.top - itemBox.top;
    const below = itemBox.bottom - paneBox.bottom;
    if (above > paneBox.height || below > paneBox.height) {
      pane.scrollTop +=
        itemBox.top - paneBox.top - (paneBox.height - itemBox.height) / 2;
    } else if (above > 0) {
      pane.scrollTop -= above;
    } else if (below > 0) {
      pane.scrollTop += below;
    }
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the current prompt or the list changes
  useEffect(() => place.current(), [current, prompts]);
  // The panel may get its size after the first placement (layout, a restored width, a window resize).
  const hasList = prompts.length > 0;
  useEffect(() => {
    const ol = list.current;
    const pane = ol && scrollParent(ol);
    if (!hasList || !ol || !pane) {
      return;
    }
    const resized = new ResizeObserver(() => place.current());
    resized.observe(pane);
    resized.observe(ol);
    return () => resized.disconnect();
  }, [hasList]);

  if (prompts.length === 0) {
    return (
      <div className="text-muted text-sm px-(--pane-x) py-2">
        No prompts yet.
      </div>
    );
  }
  return (
    <ol ref={list} className="text-sm">
      {prompts.map((p, i) => {
        const running = busy && i === prompts.length - 1;
        return (
          <li key={p.entryId}>
            <button
              type="button"
              aria-current={p.entryId === current ? 'true' : undefined}
              className={cn(
                'w-full text-left px-(--pane-x) py-1.5 cursor-pointer',
                p.entryId === current
                  ? 'bg-fg/6 shadow-[inset_2px_0_0_var(--color-muted)]'
                  : 'hover:bg-fg/4',
              )}
              onClick={() => {
                pick(p.entryId);
                onPick?.();
              }}
            >
              <div className="flex flex-row gap-x-1.5 text-xs text-muted">
                <span>
                  #{p.index} · {formatDateShortTime(p.startedAt)}
                </span>
                <span className="ml-auto">
                  {running ? (
                    <span className="text-yellow">running…</span>
                  ) : (
                    p.endedAt &&
                    formatDuration(
                      new Date(p.endedAt).getTime() -
                        new Date(p.startedAt).getTime(),
                    )
                  )}
                </span>
              </div>
              <div
                className={cn(
                  'line-clamp-2 break-words',
                  p.entryId !== current && 'text-fg/80',
                )}
              >
                {p.text || <span className="text-muted">(empty)</span>}
              </div>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** Below xl, where there's no room for the side panel. */
