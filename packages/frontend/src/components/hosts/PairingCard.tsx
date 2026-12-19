import { Box } from '@pi-aggregator/design/components';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { createPairingCode } from '#/lib/api';
import { authConfigQueryOptions } from '../queries';
import { buttonClass } from '../ui';

function useSecondsLeft(expiresAt: string | undefined) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!expiresAt) {
      return;
    }
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);
  return expiresAt
    ? Math.max(0, Math.floor((new Date(expiresAt).getTime() - now) / 1000))
    : 0;
}

export function PairingCard() {
  const create = useMutation({ mutationFn: createPairingCode });
  const left = useSecondsLeft(create.data?.expiresAt);
  const active = create.data && left > 0;
  const origin =
    useQuery(authConfigQueryOptions).data?.baseUrl ?? location.origin;

  return (
    <Box>
      <Box.Header title="connect a machine" uppercase />
      <ol className="list-decimal pl-[4ch] space-y-1">
        <li>
          Install the plugin on that machine (see the README):{' '}
          <code className="bg-fg/10 px-1">
            pi install ~/pimux/packages/plugin
          </code>
        </li>
        <li>
          In pi, run{' '}
          <code className="bg-fg/10 px-1">/pimux login {origin}</code>
        </li>
        <li>Enter the one-time code:</li>
      </ol>
      <div className="mt-2 flex flex-row items-center gap-3 flex-wrap">
        {active ? (
          <>
            <span className="text-3xl font-bold tracking-widest select-all">
              {create.data?.code}
            </span>
            <span className="text-muted text-sm">
              valid {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
              , single use
            </span>
          </>
        ) : (
          <button
            type="button"
            className={buttonClass}
            disabled={create.isPending}
            onClick={() => create.mutate()}
          >
            {create.data ? 'new code' : 'show code'}
          </button>
        )}
        {create.error && (
          <span className="text-red">{create.error.message}</span>
        )}
      </div>
    </Box>
  );
}
