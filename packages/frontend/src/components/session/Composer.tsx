import { cn } from '@pi-aggregator/design';
import { useMutation } from '@tanstack/react-query';
import { ImagePlus, X } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  abortSession,
  type PromptMode,
  sendPrompt,
  uploadArtifact,
} from '#/lib/api';
import { takeDraft } from '#/lib/drafts';
import type { Access, SessionState } from '#/lib/dtos';
import { buttonClass, dangerButtonClass } from '../ui';

interface Attachment {
  id: string;
  url: string;
}

export interface ComposerProps {
  base: string;
  state: SessionState | null;
  queueLength: number;
  access: Access;
}

/**
 * Like pi's editor: idle → send starts a run. Busy → "steer" goes into the running turn,
 * "queue" waits until the agent settles (and stays editable until then).
 * Keys: Ctrl/Cmd+Enter = send/steer, Alt+Enter = queue.
 */
export function Composer({ base, state, queueLength, access }: ComposerProps) {
  const [text, setText] = useState(() => takeDraft(base));
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);

  const busy = state?.live?.busy ?? false;
  const usable = Boolean(
    state?.connected && !state.readOnly && access !== 'read',
  );

  const send = useMutation({
    mutationFn: (mode: PromptMode) =>
      sendPrompt(base, {
        text,
        artifactIds: attachments.map((a) => a.id),
        mode,
      }),
    onSuccess: () => {
      setText('');
      for (const a of attachments) {
        URL.revokeObjectURL(a.url);
      }
      setAttachments([]);
    },
  });
  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      for (const file of files) {
        const { id } = await uploadArtifact(base, file);
        setAttachments((list) => [
          ...list,
          { id, url: URL.createObjectURL(file) },
        ]);
      }
    },
  });
  const abort = useMutation({
    mutationFn: (clearQueue: boolean) => abortSession(base, clearQueue),
  });

  const empty = text.trim() === '' && attachments.length === 0;
  const canSend = usable && !empty && !send.isPending && !upload.isPending;
  const error = send.error ?? upload.error ?? abort.error;

  if (!usable) {
    return (
      <div className="text-muted text-sm py-2">
        {access === 'read'
          ? 'You can watch this session; its owner has not allowed you to prompt.'
          : state?.readOnly
            ? 'Subagent sessions are read-only.'
            : 'Not connected — prompts are available while pi runs on the host.'}
      </div>
    );
  }

  return (
    <div className="py-2 space-y-1">
      {attachments.length > 0 && (
        <div className="flex flex-row flex-wrap gap-1">
          {attachments.map((a) => (
            <div key={a.id} className="relative">
              <img
                src={a.url}
                alt="attachment"
                className="h-16 w-16 object-cover border border-muted"
              />
              <button
                type="button"
                aria-label="remove attachment"
                className="absolute -top-1 -right-1 bg-bg border border-fg cursor-pointer"
                onClick={() =>
                  setAttachments((list) => list.filter((x) => x.id !== a.id))
                }
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || !canSend) {
            return;
          }
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            send.mutate('now');
          } else if (e.altKey) {
            e.preventDefault();
            send.mutate('queue');
          }
        }}
        rows={Math.min(8, Math.max(2, text.split('\n').length))}
        placeholder={busy ? 'steer or queue a message…' : 'message pi…'}
        aria-label="prompt"
        className="w-full bg-transparent border border-muted p-1 resize-none focus:outline-none focus:border-fg"
      />
      <div className="flex flex-row flex-wrap items-center gap-1">
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            upload.mutate([...(e.target.files ?? [])]);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          aria-label="attach image"
          title="attach image"
          className={buttonClass}
          disabled={upload.isPending}
          onClick={() => fileInput.current?.click()}
        >
          <ImagePlus size={18} className="inline" />
        </button>
        <span className="flex-1" />
        {busy && (
          <>
            <button
              type="button"
              className={dangerButtonClass}
              disabled={abort.isPending}
              onClick={() => abort.mutate(false)}
            >
              stop
            </button>
            {queueLength > 0 && (
              <button
                type="button"
                className={dangerButtonClass}
                disabled={abort.isPending}
                onClick={() => abort.mutate(true)}
              >
                stop + clear
              </button>
            )}
          </>
        )}
        {busy ? (
          <>
            <button
              type="button"
              title="deliver into the running turn (Ctrl+Enter)"
              className={buttonClass}
              disabled={!canSend}
              onClick={() => send.mutate('now')}
            >
              steer
            </button>
            <button
              type="button"
              title="send after the agent finishes (Alt+Enter)"
              className={cn(buttonClass, 'font-bold')}
              disabled={!canSend}
              onClick={() => send.mutate('queue')}
            >
              queue
            </button>
          </>
        ) : (
          <button
            type="button"
            title="Ctrl+Enter"
            className={cn(buttonClass, 'font-bold')}
            disabled={!canSend}
            onClick={() => send.mutate('queue')}
          >
            send
          </button>
        )}
      </div>
      {error && <div className="text-red text-sm">{error.message}</div>}
    </div>
  );
}
