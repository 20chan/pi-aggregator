import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ChevronLeft, Ellipsis, Pencil, WifiOff } from 'lucide-react';
import { useState } from 'react';
import { renameSession } from '#/lib/api';
import type { Access, SessionState, SessionSummary } from '#/lib/dtos';
import { statusOf } from '#/lib/sessionRows';
import { sessionLabel } from '#/lib/utils';
import { StatusBadge } from '../StatusBadge';
import { buttonClass, inputClass } from '../ui';

function NameEditor({
  base,
  name,
  onDone,
}: {
  base: string;
  name: string;
  onDone: () => void;
}) {
  const [value, setValue] = useState(name);
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: () => renameSession(base, value),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['sessions'] });
      onDone();
    },
  });
  return (
    <form
      className="flex flex-row flex-wrap items-center gap-1 min-w-0 flex-1"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <input
        className={`${inputClass} flex-1 min-w-40 font-bold`}
        value={value}
        maxLength={200}
        placeholder="session name (empty: use the first prompt)"
        aria-label="session name"
        // biome-ignore lint/a11y/noAutofocus: opened by an explicit click on rename
        autoFocus
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && onDone()}
      />
      <button type="submit" className={buttonClass} disabled={save.isPending}>
        save
      </button>
      <button type="button" className={buttonClass} onClick={onDone}>
        cancel
      </button>
      {save.error && (
        <span className="text-red text-sm w-full">{save.error.message}</span>
      )}
    </form>
  );
}

/**
 * Sticky at the top of the session: name and status, then where it runs (from lg).
 * Phones: back and the inspector (⋯) on either side, as 40px touch targets.
 */
export function SessionHeader({
  summary,
  state,
  open,
  base,
  access,
  onInspect,
}: {
  summary: SessionSummary;
  state: SessionState | null;
  open: boolean;
  base: string;
  access: Access;
  /** Opens the inspector where it isn't docked (below xl). */
  onInspect: () => void;
}) {
  const s = state ?? summary;
  const waiting = s.live?.waitingUi;
  const [editing, setEditing] = useState(false);

  return (
    <div
      data-session-bar
      className="sticky top-(--header-height) z-30 h-(--session-bar-height) bg-bg border-b border-muted/40 max-lg:border-fg flex flex-row items-center gap-1 min-w-0"
    >
      <Link
        to="/"
        aria-label="back to sessions"
        className="lg:hidden -ml-2 size-10 shrink-0 flex items-center justify-center"
      >
        <ChevronLeft className="size-5.5" />
      </Link>
      <div className="flex-1 min-w-0">
        {editing ? (
          <NameEditor
            base={base}
            name={s.name ?? ''}
            onDone={() => setEditing(false)}
          />
        ) : (
          <div className="flex flex-row items-center gap-2 min-w-0">
            <span
              className="font-bold truncate min-w-0"
              title={sessionLabel(s)}
            >
              {sessionLabel(s)}
            </span>
            {access !== 'read' && (
              <button
                type="button"
                aria-label="rename session"
                title="rename (same as /name in pi)"
                className="max-lg:hidden shrink-0 text-muted hover:text-fg cursor-pointer"
                onClick={() => setEditing(true)}
              >
                <Pencil size={13} />
              </button>
            )}
            <span
              className="shrink-0 max-lg:ml-auto"
              title={
                waiting
                  ? `waiting for input on the host: ${waiting.title ?? ''}`
                  : undefined
              }
            >
              <StatusBadge status={statusOf(s)} />
            </span>
            {!open && (
              <span title="reconnecting" className="shrink-0 text-muted">
                <WifiOff size={14} />
              </span>
            )}
          </div>
        )}
        <div className="max-lg:hidden text-xs text-muted truncate">
          {summary.hostName} · {s.cwd}
        </div>
      </div>
      <button
        type="button"
        aria-label="session details"
        className="xl:hidden -mr-2 size-10 shrink-0 flex items-center justify-center cursor-pointer"
        onClick={onInspect}
      >
        <Ellipsis className="size-5.5" />
      </button>
    </div>
  );
}
