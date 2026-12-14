import { cn } from '@pi-aggregator/design';
import { ListOrdered, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Prompt } from '#/lib/branch';
import { formatDuration } from '#/lib/utils';
import { entryAnchor } from './Transcript';

const clock = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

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
    const headerBottom =
      document.querySelector('header')?.getBoundingClientRect().bottom ?? 0;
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
    return <div className="text-muted text-sm">No prompts yet.</div>;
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
                'w-full text-left px-1.5 py-1 border-l-2 cursor-pointer hover:bg-fg/10',
                p.entryId === current
                  ? 'border-fg bg-fg/10'
                  : 'border-transparent',
              )}
              onClick={() => {
                pick(p.entryId);
                onPick?.();
              }}
            >
              <div className="flex flex-row gap-1.5 text-muted">
                <span>#{p.index}</span>
                <span>{clock(p.startedAt)}</span>
                <span className="flex-1" />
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
        className="text-muted underline cursor-pointer inline-flex items-center gap-1"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <ListOrdered size={14} />
        prompts ({props.prompts.length})
      </button>
      {open && (
        <div className="fixed inset-x-0 bottom-0 top-(--header-height) z-90 bg-bg p-(--layout-padding) overflow-y-auto xl:hidden">
          <div className="flex flex-row items-center mb-1">
            <span className="font-bold uppercase flex-1">prompts</span>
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
      )}
    </>
  );
}
