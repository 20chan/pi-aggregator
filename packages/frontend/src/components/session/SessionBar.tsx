import { cn } from '@pi-aggregator/design';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronUp, Pencil, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { fetchModels, renameSession, setModel } from '#/lib/api';
import type { Access, SessionState, SessionSummary } from '#/lib/dtos';
import { statusOf } from '#/lib/sessionRows';
import { sessionLabel } from '#/lib/utils';
import { StatusBadge } from '../StatusBadge';
import { buttonClass, inputClass } from '../ui';
import { SessionControls } from './SessionControls';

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

/** The model picker as a chip in the bar: tapping opens the native list right away. */
function ModelChip({ base, model }: { base: string; model: string | null }) {
  const models = useQuery({
    queryKey: ['models', base],
    queryFn: () => fetchModels(base),
    staleTime: 60_000,
  });
  const change = useMutation({
    mutationFn: (id: string) => setModel(base, { model: id }),
  });
  return (
    <select
      aria-label="model"
      title={change.error?.message ?? model ?? 'model'}
      className={`${inputClass} max-w-32 sm:max-w-56 text-xs py-0.5 shrink-0 ${change.error ? 'border-red' : ''}`}
      value={model ?? ''}
      disabled={change.isPending}
      onChange={(e) => change.mutate(e.target.value)}
    >
      {!models.data?.models.some((m) => m.id === model) && (
        <option value={model ?? ''}>{model ?? '…'}</option>
      )}
      {models.data?.models.map((m) => (
        <option key={m.id} value={m.id}>
          {m.id}
        </option>
      ))}
    </select>
  );
}

/**
 * One line under the site header, always visible: status, name (✎), model, and ⋯ for the rest.
 * The details unfold over the transcript, so opening them never moves what's being read.
 */
export function SessionBar({
  summary,
  state,
  open,
  base,
  access,
  className,
}: {
  summary: SessionSummary;
  state: SessionState | null;
  open: boolean;
  base: string;
  access: Access;
  className?: string;
}) {
  const s = state ?? summary;
  const waiting = s.live?.waitingUi;
  const [editing, setEditing] = useState(false);
  const [details, setDetails] = useState(false);
  const [renamingInPanel, setRenamingInPanel] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  const canRename = access !== 'read';
  const drivable = Boolean(s.connected && !s.readOnly && access !== 'read');

  useEffect(() => {
    if (!details) {
      return;
    }
    const onPointer = (e: PointerEvent) => {
      if (!bar.current?.contains(e.target as Node)) {
        setDetails(false);
      }
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDetails(false);
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [details]);

  return (
    <div
      ref={bar}
      data-session-bar
      className={cn(
        'sticky top-(--header-height) z-30 bg-bg border-b border-muted mb-2',
        className,
      )}
    >
      <div className="h-(--session-bar-height) flex flex-row items-center gap-2 min-w-0">
        {editing ? (
          <NameEditor
            base={base}
            name={s.name ?? ''}
            onDone={() => setEditing(false)}
          />
        ) : (
          <>
            <button
              type="button"
              className="font-bold truncate min-w-0 text-left cursor-pointer"
              title={sessionLabel(s)}
              onClick={() => setDetails(!details)}
            >
              {sessionLabel(s)}
            </button>
            {canRename && (
              <button
                type="button"
                aria-label="rename session"
                title="rename (same as /name in pi)"
                className="max-sm:hidden shrink-0 text-muted hover:text-fg cursor-pointer"
                onClick={() => setEditing(true)}
              >
                <Pencil size={14} />
              </button>
            )}
            <span className="flex-1" />
            <span
              title={
                waiting
                  ? `waiting for input on the host: ${waiting.title ?? ''}`
                  : undefined
              }
              className="shrink-0"
            >
              <StatusBadge status={statusOf(s)} />
            </span>
            {!open && (
              <span title="reconnecting" className="shrink-0 text-muted">
                <WifiOff size={14} />
              </span>
            )}
            {drivable && (
              <span className="max-sm:hidden shrink-0">
                <ModelChip base={base} model={s.model} />
              </span>
            )}
            <button
              type="button"
              aria-label="session details"
              aria-expanded={details}
              title="details and controls"
              className="shrink-0 text-muted hover:text-fg cursor-pointer"
              onClick={() => setDetails(!details)}
            >
              {details ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
            </button>
          </>
        )}
      </div>
      {details && (
        <div className="absolute inset-x-0 top-full z-10 bg-bg border border-fg p-2 space-y-2 text-sm max-h-[70dvh] overflow-y-auto shadow-[0_4px_12px_rgb(0_0_0/0.2)]">
          {renamingInPanel ? (
            <NameEditor
              base={base}
              name={s.name ?? ''}
              onDone={() => setRenamingInPanel(false)}
            />
          ) : (
            <div className="flex flex-row items-center gap-2 min-w-0">
              <span className="text-muted shrink-0">name</span>
              <span
                className={`min-w-0 break-words ${s.name ? 'font-bold' : 'text-muted'}`}
              >
                {s.name ?? 'none (showing the first prompt)'}
              </span>
              {canRename && (
                <button
                  type="button"
                  className={`${buttonClass} shrink-0 ml-auto`}
                  onClick={() => setRenamingInPanel(true)}
                >
                  rename
                </button>
              )}
            </div>
          )}
          <div className="text-muted flex flex-row flex-wrap gap-x-3">
            <span>{summary.hostName}</span>
            <span className="break-all">{s.cwd}</span>
            {s.model && !drivable && <span>{s.model}</span>}
            {s.thinking && s.thinking !== 'off' && (
              <span>thinking {s.thinking}</span>
            )}
            {s.readOnly && <span>read-only (subagent)</span>}
          </div>
          {waiting && !s.uiRequest && (
            <div className="text-yellow">
              waiting for input on the host terminal
              {waiting.title ? `: ${waiting.title}` : ''}
            </div>
          )}
          <SessionControls base={base} state={state} access={access} />
        </div>
      )}
    </div>
  );
}
