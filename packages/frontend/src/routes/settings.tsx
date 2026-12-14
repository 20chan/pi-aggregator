import { Box } from '@pi-aggregator/design/components';
import { Page } from '@pi-aggregator/design/layouts';
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { meQueryOptions } from '#/components/queries';
import { NotificationsBox } from '#/components/settings/NotificationsBox';
import { PasswordBox } from '#/components/settings/PasswordBox';
import { buttonClass, inputClass } from '#/components/ui';
import { logout, setRetention } from '#/lib/api';

export const Route = createFileRoute('/settings')({
  component: RouteComponent,
});

function RouteComponent() {
  const me = useSuspenseQuery(meQueryOptions).data;
  const queryClient = useQueryClient();
  const [forever, setForever] = useState(me.retentionDays === null);
  const [days, setDays] = useState(me.retentionDays ?? 90);

  const save = useMutation({
    mutationFn: () => setRetention(forever ? null : days),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['me'] }),
  });
  const signOut = useMutation({
    mutationFn: logout,
    onSuccess: () => {
      location.href = '/';
    },
  });
  const shortening =
    !forever && (me.retentionDays === null || days < me.retentionDays);

  return (
    <Page className="space-y-(--layout-gap) max-w-3xl">
      <Box>
        <Box.Header title="account" uppercase />
        <div>
          {me.name} <span className="text-muted">{me.email}</span>
        </div>
        <button
          type="button"
          className={`${buttonClass} mt-2`}
          onClick={() => signOut.mutate()}
        >
          log out
        </button>
      </Box>
      {me.password && <PasswordBox />}
      <NotificationsBox />
      <Box>
        <Box.Header title="transcript retention" uppercase />
        <p className="text-muted text-sm mb-2">
          Mirrored transcripts are stored encrypted. Sessions idle longer than
          this are deleted daily (pi's own session files on your machines are
          never touched).
        </p>
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (
              !shortening ||
              confirm(
                `Delete mirrored sessions idle for more than ${days} days? This can't be undone.`,
              )
            ) {
              save.mutate();
            }
          }}
        >
          <label className="flex flex-row gap-2 items-center">
            <input
              type="radio"
              checked={forever}
              onChange={() => setForever(true)}
            />
            keep forever
          </label>
          <label className="flex flex-row gap-2 items-center">
            <input
              type="radio"
              checked={!forever}
              onChange={() => setForever(false)}
            />
            delete after
            <input
              type="number"
              min={1}
              max={36500}
              value={days}
              disabled={forever}
              onChange={(e) => setDays(Number(e.target.value))}
              className={`${inputClass} w-20`}
              aria-label="days"
            />
            days
          </label>
          <button
            type="submit"
            className={buttonClass}
            disabled={save.isPending}
          >
            save
          </button>
          {save.isSuccess && <span className="text-green ml-2">saved</span>}
          {save.error && (
            <span className="text-red ml-2">{save.error.message}</span>
          )}
        </form>
      </Box>
    </Page>
  );
}
