import { cn } from '@pi-aggregator/design';
import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
    return () => {
      window.removeEventListener('scroll', onScroll);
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

export function PromptList({ prompts, busy, onPick, load }: PromptListProps) {
  const [current, pick] = useCurrentPrompt(prompts, load);

  if (prompts.length === 0) {
    return (
      <div className="text-muted text-sm px-(--layout-padding)">
        No prompts yet.
      </div>
    );
  }
  return (
    <ol className="text-sm">
      {prompts.map((p, i) => {
        const running = busy && i === prompts.length - 1;
        return (
          <li key={p.entryId}>
            <button
              type="button"
              className={cn(
                'w-full text-left px-(--layout-padding) py-1 cursor-pointer',
                p.entryId === current
                  ? 'bg-fg/10 shadow-[inset_2px_0_0_var(--color-fg)]'
                  : 'hover:bg-fg/5',
              )}
              onClick={() => {
                pick(p.entryId);
                onPick?.();
              }}
            >
              <div className="flex flex-row flex-wrap gap-x-1.5 text-muted">
                <span>#{p.index}</span>
                {running ? (
                  <span className="text-yellow">running…</span>
                ) : (
                  p.endedAt && (
                    <span>
                      {formatDuration(
                        new Date(p.endedAt).getTime() -
                          new Date(p.startedAt).getTime(),
                      )}
                    </span>
                  )
                )}
                <span className="ml-auto">
                  {formatDateShortTime(p.startedAt)}
                </span>
              </div>
              <div className="line-clamp-2 break-words">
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
export function PromptDrawer(props: PromptListProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="text-muted underline cursor-pointer"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        prompts ({props.prompts.length})
      </button>
      {open &&
        createPortal(
          <>
            <button
              type="button"
              // Click-outside only; the ✕ and Esc are the accessible ways out.
              aria-hidden="true"
              tabIndex={-1}
              className="max-sm:hidden xl:hidden fixed inset-x-0 bottom-0 top-(--header-height) z-80 bg-fg/30 cursor-default"
              onClick={() => setOpen(false)}
            />
            {/* Phones: full screen. Wider: a left drawer the width of the docked list. */}
            <div className="fixed inset-x-0 bottom-0 top-(--header-height) z-90 bg-bg pb-(--layout-padding) overflow-y-auto xl:hidden sm:right-auto sm:w-96 sm:border-r sm:border-fg">
              <div className="sticky top-0 z-10 bg-bg flex flex-row items-center px-(--layout-padding) pt-(--layout-padding) pb-0.5 mb-1 border-b border-muted">
                <span className="font-bold uppercase flex-1">
                  prompts ({props.prompts.length})
                </span>
                <button
                  type="button"
                  aria-label="close prompts"
                  className="cursor-pointer"
                  onClick={() => setOpen(false)}
                >
                  <X size={20} />
                </button>
              </div>
              <PromptList {...props} onPick={() => setOpen(false)} />
            </div>
          </>,
          document.body,
        )}
    </>
  );
}
