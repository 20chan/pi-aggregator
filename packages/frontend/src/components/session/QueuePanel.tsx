import { useMutation } from '@tanstack/react-query';
import { ArrowUp, Pencil, X } from 'lucide-react';
import { useState } from 'react';
import { deleteQueueItem, editQueueItem, reorderQueue } from '#/lib/api';
import type { QueueItem } from '#/lib/dtos';
import { buttonClass } from '../ui';

const iconButton =
  'p-1 cursor-pointer text-muted hover:text-fg disabled:cursor-default';

function QueueRow({
  base,
  item,
  index,
  ids,
}: {
  base: string;
  item: QueueItem;
  index: number;
  ids: string[];
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const edit = useMutation({
    mutationFn: (text: string) => editQueueItem(base, item.id, text),
    onSuccess: () => setDraft(null),
  });
  const remove = useMutation({
    mutationFn: () => deleteQueueItem(base, item.id),
  });
  const moveUp = useMutation({
    mutationFn: () => {
      const order = [...ids];
      order.splice(index, 1);
      order.splice(index - 1, 0, item.id);
      return reorderQueue(base, order);
    },
  });
  const error = edit.error ?? remove.error ?? moveUp.error;

  return (
    <li className="py-1 border-b border-muted/30">
      {draft === null ? (
        <div className="flex flex-row items-start gap-1">
          <span className="text-muted shrink-0">{index + 1}.</span>
          <span className="flex-1 min-w-0 line-clamp-3 whitespace-pre-wrap break-words">
            {item.text}
            {item.artifactIds.length > 0 && (
              <span className="text-muted">
                {' '}
                [+{item.artifactIds.length} image]
              </span>
            )}
          </span>
          <button
            type="button"
            aria-label="move up"
            className={iconButton}
            disabled={index === 0 || moveUp.isPending}
            onClick={() => moveUp.mutate()}
          >
            <ArrowUp size={16} />
          </button>
          <button
            type="button"
            aria-label="edit"
            className={iconButton}
            onClick={() => setDraft(item.text)}
          >
            <Pencil size={16} />
          </button>
          <button
            type="button"
            aria-label="remove"
            className={iconButton}
            disabled={remove.isPending}
            onClick={() => remove.mutate()}
          >
            <X size={16} />
          </button>
        </div>
      ) : (
        <form
          className="space-y-1"
          onSubmit={(e) => {
            e.preventDefault();
            edit.mutate(draft);
          }}
        >
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={Math.min(8, Math.max(2, draft.split('\n').length))}
            aria-label="queued prompt"
            className="w-full bg-transparent border border-muted p-1 resize-none focus:outline-none focus:border-fg"
          />
          <div className="flex flex-row gap-1 justify-end">
            <button
              type="button"
              className={buttonClass}
              onClick={() => setDraft(null)}
            >
              cancel
            </button>
            <button
              type="submit"
              className={buttonClass}
              disabled={edit.isPending}
            >
              save
            </button>
          </div>
        </form>
      )}
      {error && <div className="text-red text-sm">{error.message}</div>}
    </li>
  );
}

/** Prompts waiting for the agent to finish; editable until they are sent. */
export function QueuePanel({
  base,
  queue,
}: {
  base: string;
  queue: QueueItem[];
}) {
  if (queue.length === 0) {
    return null;
  }
  const ids = queue.map((q) => q.id);
  return (
    <div className="border-t border-muted pt-1">
      <div className="text-sm text-muted">
        queued — sent when the agent finishes
      </div>
      <ul className="max-h-[30dvh] overflow-y-auto">
        {queue.map((item, index) => (
          <QueueRow
            key={item.id}
            base={base}
            item={item}
            index={index}
            ids={ids}
          />
        ))}
      </ul>
    </div>
  );
}
