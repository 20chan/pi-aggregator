import { cn } from '@pi-aggregator/design';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { type Prompt, promptsOf } from '#/lib/branch';
import type { ContentBlock, EntryRow } from '#/lib/dtos';
import { entryAnchor } from './Transcript';

/**
 * The prompt whose answer is being read, while no prompt is visible between the header and the
 * composer (`data-composer`): if one is, the reader can already see where they are.
 */
function usePinned(branch: EntryRow[]) {
  const prompts = useMemo(() => promptsOf(branch), [branch]);
  const [pinned, setPinned] = useState<Prompt | null>(null);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const top =
        document.querySelector('header')?.getBoundingClientRect().bottom ?? 0;
      const bottom =
        document.querySelector('[data-composer]')?.getBoundingClientRect()
          .top ?? window.innerHeight;
      let current: Prompt | null = null;
      let anyVisible = false;
      for (const p of prompts) {
        const rect = document
          .getElementById(entryAnchor(p.entryId))
          ?.getBoundingClientRect();
        if (!rect) {
          continue;
        }
        if (rect.top <= top) {
          current = p;
        }
        anyVisible ||= rect.bottom > top + 4 && rect.top < bottom;
      }
      setPinned(anyVisible ? null : current);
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

function rawText(content: string | ContentBlock[] | undefined) {
  if (typeof content === 'string') {
    return content.trim();
  }
  const blocks = content ?? [];
  const text = blocks
    .flatMap((b) => (b.type === 'text' ? [b.text] : []))
    .join('\n')
    .trim();
  return text || (blocks.some((b) => b.type === 'image') ? '[image]' : '');
}

// Zero-height sticky wrapper with an absolute child: the pinned copy overlays the transcript, so
// showing, hiding or expanding it never moves the content under it.
export function PinnedPrompt({ branch }: { branch: EntryRow[] }) {
  const prompt = usePinned(branch);
  const id = prompt?.entryId;
  const content = id
    ? branch.find((r) => r.entry.id === id)?.entry.message?.content
    : undefined;
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const body = useRef<HTMLDivElement>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a different prompt starts collapsed
  useEffect(() => setExpanded(false), [id]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-measure when the pinned prompt changes
  useLayoutEffect(() => {
    const el = body.current;
    setOverflows(Boolean(el && el.scrollHeight > el.clientHeight + 1));
  }, [id]);

  if (!prompt) {
    return null;
  }
  return (
    <div className="sticky top-(--header-height) z-20 h-0">
      <button
        type="button"
        className="absolute inset-x-0 top-0 flex flex-row items-start gap-2 px-2 py-1 text-left text-sm leading-snug cursor-pointer bg-[color-mix(in_srgb,var(--color-fg)_10%,var(--color-bg))] border-l-2 border-fg shadow-[0_2px_6px_rgb(0_0_0/0.15)]"
        aria-expanded={expanded}
        title={expanded ? 'collapse' : 'show the whole prompt'}
        onClick={() => setExpanded(!expanded)}
      >
        <span className="shrink-0 text-muted">#{prompt.index}</span>
        <div
          ref={body}
          className={cn(
            'flex-1 min-w-0 break-words',
            expanded
              ? 'whitespace-pre-wrap max-h-[50dvh] overflow-y-auto'
              : 'line-clamp-2',
          )}
        >
          {expanded ? rawText(content) : prompt.text}
        </div>
        {(overflows || expanded) && (
          <span className="shrink-0 text-muted">
            {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </span>
        )}
      </button>
    </div>
  );
}
