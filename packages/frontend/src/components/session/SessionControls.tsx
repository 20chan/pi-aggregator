import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import {
  compactSession,
  deleteSession,
  fetchModels,
  setModel,
  stopSession,
} from '#/lib/api';
import type { Access, SessionState } from '#/lib/dtos';
import { buttonClass, dangerButtonClass, inputClass } from '../ui';
import { ArtifactsPanel } from './ArtifactsPanel';

export function SessionControls({
  base,
  state,
  access,
}: {
  base: string;
  state: SessionState | null;
  access: Access;
}) {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const owner = access === 'owner';
  const drivable = Boolean(
    state?.connected && !state.readOnly && access !== 'read',
  );

  const models = useQuery({
    queryKey: ['models', base],
    queryFn: () => fetchModels(base),
    enabled: open && drivable,
    staleTime: 60_000,
  });
  const change = useMutation({
    mutationFn: (body: { model?: string; thinking?: string }) =>
      setModel(base, body),
  });
  const compact = useMutation({ mutationFn: () => compactSession(base) });
  const remove = useMutation({
    mutationFn: () => deleteSession(base),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['sessions'] });
      await navigate({ to: '/' });
    },
  });
  const stop = useMutation({ mutationFn: () => stopSession(base) });
  const error =
    models.error ?? change.error ?? compact.error ?? remove.error ?? stop.error;

  return (
    <div className="text-sm">
      <button
        type="button"
        className="text-muted underline cursor-pointer"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        {open ? 'hide controls' : 'controls'}
      </button>
      {open && (
        <div className="mt-1 p-2 border border-muted space-y-2">
          {drivable && (
            <div className="flex flex-row flex-wrap gap-2 items-center">
              <label className="flex flex-row gap-1 items-center min-w-0">
                <span className="text-muted">model</span>
                <select
                  className={inputClass}
                  value={state?.model ?? ''}
                  disabled={!models.data || change.isPending}
                  onChange={(e) => change.mutate({ model: e.target.value })}
                >
                  {!models.data && <option>{state?.model ?? '…'}</option>}
                  {models.data?.models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.id}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-row gap-1 items-center">
                <span className="text-muted">thinking</span>
                <select
                  className={inputClass}
                  value={state?.thinking ?? 'off'}
                  disabled={!models.data || change.isPending}
                  onChange={(e) => change.mutate({ thinking: e.target.value })}
                >
                  {(
                    models.data?.thinkingLevels ?? [state?.thinking ?? 'off']
                  ).map((level) => (
                    <option key={level} value={level}>
                      {level}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <div className="flex flex-row flex-wrap gap-1">
            {drivable && (
              <button
                type="button"
                className={buttonClass}
                disabled={compact.isPending || state?.live?.busy}
                onClick={() => compact.mutate()}
              >
                compact
              </button>
            )}
            {owner && state?.daemon && state.connected && (
              <button
                type="button"
                className={dangerButtonClass}
                disabled={stop.isPending}
                onClick={() => {
                  if (
                    confirm(
                      'Stop this pi process? The session can be resumed later.',
                    )
                  ) {
                    stop.mutate();
                  }
                }}
              >
                stop process
              </button>
            )}
            {owner && !state?.connected && (
              <button
                type="button"
                className={dangerButtonClass}
                disabled={remove.isPending}
                onClick={() => {
                  if (
                    confirm(
                      'Delete this mirrored session (and its subagent children) from the aggregator? The pi session file on the host is kept.',
                    )
                  ) {
                    remove.mutate();
                  }
                }}
              >
                delete mirror
              </button>
            )}
          </div>
          {error && <div className="text-red">{error.message}</div>}
          <div className="border-t border-muted pt-1">
            <div className="text-muted mb-1">images &amp; files</div>
            <ArtifactsPanel canFetch={owner && Boolean(state?.connected)} />
          </div>
        </div>
      )}
    </div>
  );
}
