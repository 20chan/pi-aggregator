import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { renameSession } from '#/lib/api';
import type { SessionState, SessionSummary } from '#/lib/dtos';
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

export function SessionHeader({
  summary,
  state,
  open,
  base,
}: {
  summary: SessionSummary;
  state: SessionState | null;
  open: boolean;
  base: string;
}) {
  const s = state ?? summary;
  const waiting = s.live?.waitingUi;
  const [editing, setEditing] = useState(false);
  const canRename = summary.access !== 'read';

  return (
    <div className="border-b border-muted pb-1 mb-2">
      <div className="flex flex-row items-center gap-2 min-w-0">
        {editing ? (
          <NameEditor
            base={base}
            name={s.name ?? ''}
            onDone={() => setEditing(false)}
          />
        ) : (
          <>
            <span className="font-bold truncate">{sessionLabel(s)}</span>
            {canRename && (
              <button
                type="button"
                aria-label="rename session"
                title="rename (same as /name in pi)"
                className="shrink-0 text-muted hover:text-fg cursor-pointer"
                onClick={() => setEditing(true)}
              >
                <Pencil size={14} />
              </button>
            )}
          </>
        )}
        <StatusBadge status={statusOf(s)} />
        {!open && (
          <span className="text-muted text-sm shrink-0">(reconnecting)</span>
        )}
      </div>
      <div className="text-sm text-muted flex flex-row flex-wrap gap-x-3">
        <span>{summary.hostName}</span>
        <span className="truncate max-w-full">{s.cwd}</span>
        {s.model && <span>{s.model}</span>}
        {s.thinking && s.thinking !== 'off' && (
          <span>thinking {s.thinking}</span>
        )}
        {s.readOnly && <span>read-only (subagent)</span>}
      </div>
      {waiting && !s.uiRequest && (
        <div className="text-sm text-yellow">
          waiting for input on the host terminal
          {waiting.title ? `: ${waiting.title}` : ''}
        </div>
      )}
    </div>
  );
}
