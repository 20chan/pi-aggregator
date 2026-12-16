import type { UiRequest, UiResponse } from '@pi-aggregator/protocol';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { answerUi } from '#/lib/api';
import { buttonClass } from '../ui';
import { useSessionBase } from './SessionBaseContext';

/** An extension dialog (select / confirm / input / editor) of a headless session. */
export function UiDialog({ request }: { request: UiRequest }) {
  const base = useSessionBase();
  const [value, setValue] = useState(request.prefill ?? '');
  const answer = useMutation({
    mutationFn: (response: UiResponse) => answerUi(base, request.id, response),
  });
  const disabled = answer.isPending;

  return (
    <div
      className="border border-yellow p-2 my-2 space-y-2"
      role="dialog"
      aria-label={request.title}
    >
      <div className="font-bold">{request.title ?? 'pi asks'}</div>
      {request.message && (
        <div className="whitespace-pre-wrap">{request.message}</div>
      )}

      {request.method === 'select' && (
        <div className="flex flex-col gap-1">
          {request.options?.map((option) => (
            <button
              key={option}
              type="button"
              className={`${buttonClass} text-left`}
              disabled={disabled}
              onClick={() => answer.mutate({ value: option })}
            >
              {option}
            </button>
          ))}
        </div>
      )}

      {(request.method === 'input' || request.method === 'editor') && (
        <textarea
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={request.placeholder}
          rows={request.method === 'editor' ? 8 : 2}
          aria-label={request.title ?? 'answer'}
          className="w-full bg-transparent border border-muted/60 p-1 focus:outline-none focus:border-fg"
        />
      )}

      <div className="flex flex-row gap-1 justify-end">
        <button
          type="button"
          className={buttonClass}
          disabled={disabled}
          onClick={() => answer.mutate({ cancelled: true })}
        >
          cancel
        </button>
        {request.method === 'confirm' && (
          <>
            <button
              type="button"
              className={buttonClass}
              disabled={disabled}
              onClick={() => answer.mutate({ confirmed: false })}
            >
              no
            </button>
            <button
              type="button"
              className={`${buttonClass} font-bold`}
              disabled={disabled}
              onClick={() => answer.mutate({ confirmed: true })}
            >
              yes
            </button>
          </>
        )}
        {(request.method === 'input' || request.method === 'editor') && (
          <button
            type="button"
            className={`${buttonClass} font-bold`}
            disabled={disabled}
            onClick={() => answer.mutate({ value })}
          >
            submit
          </button>
        )}
      </div>
      {answer.error && (
        <div className="text-red text-sm">{answer.error.message}</div>
      )}
    </div>
  );
}
