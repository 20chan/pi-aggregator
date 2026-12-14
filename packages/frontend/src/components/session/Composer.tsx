import { cn } from '@pi-aggregator/design';
import { useMutation } from '@tanstack/react-query';
import { ImagePlus, X } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  abortSession,
  type DeliverAs,
  restoreQueue,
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
  access: Access;
}

const isTouch = () => window.matchMedia('(pointer: coarse)').matches;

/**
 * pi's editor on the web: Enter sends (steers while the agent works), Alt+Enter queues a follow-up,
 * Shift+Enter is a newline. On touch screens Enter is a newline; use the buttons.
 * Prompts go into pi's own queue, so the terminal shows them too and vice versa.
 */
export function Composer({ base, state, access }: ComposerProps) {
  const [text, setText] = useState(() => takeDraft(base));
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);

  const busy = state?.live?.busy ?? false;
  const queue = state?.live?.queue ?? [];
  const steering = queue.filter((q) => q.mode === 'steer');
  const followUps = queue.filter((q) => q.mode === 'followUp');
  // Only a daemon-started pi can hand its queue back (RPC clear_queue); a terminal pi can't via the extension API.
  const canRestore = Boolean(state?.daemon);
  const usable = Boolean(
    state?.connected && !state.readOnly && access !== 'read',
  );

  const takeBack = (
    restored: { steering: string[]; followUp: string[] } | null,
  ) => {
    const texts = [
      ...(restored?.steering ?? []),
      ...(restored?.followUp ?? []),
    ];
    if (texts.length > 0) {
      setText((current) =>
        [...texts, current].filter((t) => t.trim()).join('\n\n'),
      );
    }
  };

  const send = useMutation({
    mutationFn: (deliverAs: DeliverAs) =>
      sendPrompt(base, {
        text,
        artifactIds: attachments.map((a) => a.id),
        deliverAs,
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
    mutationFn: () => abortSession(base, canRestore),
    onSuccess: takeBack,
  });
  const restore = useMutation({
    mutationFn: () => restoreQueue(base),
    onSuccess: takeBack,
  });

  const empty = text.trim() === '' && attachments.length === 0;
  const canSend = usable && !empty && !send.isPending && !upload.isPending;
  const error = send.error ?? upload.error ?? abort.error ?? restore.error;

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
      {queue.length > 0 && (
        <div className="text-sm text-muted min-w-0">
          {[...steering, ...followUps].map((q, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: queued texts can repeat
            <div key={i} className="truncate">
              {q.mode === 'steer' ? 'Steering' : 'Follow-up'}: {q.text}
            </div>
          ))}
          {canRestore ? (
            <button
              type="button"
              className="underline cursor-pointer"
              disabled={restore.isPending}
              onClick={() => restore.mutate()}
            >
              ↳ edit all queued messages
            </button>
          ) : (
            <div>↳ to edit them, dequeue in the terminal</div>
          )}
        </div>
      )}
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing) {
            return;
          }
          if (e.altKey) {
            e.preventDefault();
            canSend && send.mutate('followUp');
          } else if (!e.shiftKey && !isTouch()) {
            e.preventDefault();
            canSend && send.mutate('steer');
          }
        }}
        rows={Math.min(8, Math.max(2, text.split('\n').length))}
        placeholder={
          busy ? 'Enter: steer · Alt+Enter: follow-up' : 'message pi…'
        }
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
          <button
            type="button"
            className={dangerButtonClass}
            title={
              canRestore
                ? 'stop and take the queued prompts back (Esc in pi)'
                : 'stop the current run; queued prompts stay queued and go after your next prompt (as in pi)'
            }
            disabled={abort.isPending}
            onClick={() => abort.mutate()}
          >
            stop
          </button>
        )}
        {busy ? (
          <>
            <button
              type="button"
              title="delivered after the current tool calls (Enter)"
              className={cn(buttonClass, 'font-bold')}
              disabled={!canSend}
              onClick={() => send.mutate('steer')}
            >
              steer
            </button>
            <button
              type="button"
              title="delivered when the agent finishes (Alt+Enter)"
              className={buttonClass}
              disabled={!canSend}
              onClick={() => send.mutate('followUp')}
            >
              follow-up
            </button>
          </>
        ) : (
          <button
            type="button"
            title="Enter"
            className={cn(buttonClass, 'font-bold')}
            disabled={!canSend}
            onClick={() => send.mutate('steer')}
          >
            send
          </button>
        )}
      </div>
      {error && <div className="text-red text-sm">{error.message}</div>}
    </div>
  );
}
