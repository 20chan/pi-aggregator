import { Page } from '@pi-aggregator/design/layouts';
import { useQueries, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import {
  hostsQueryOptions,
  resumableQueryOptions,
  sessionsQueryOptions,
} from '#/components/queries';
import { SessionList, useHostEvents } from '#/components/sessions';

export const Route = createFileRoute('/')({
  component: RouteComponent,
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(sessionsQueryOptions),
      context.queryClient.ensureQueryData(hostsQueryOptions),
    ]);
  },
});

function RouteComponent() {
  const { data: sessions } = useSuspenseQuery(sessionsQueryOptions);
  const { data: hosts } = useSuspenseQuery(hostsQueryOptions);
  useHostEvents();
  const daemonHosts = hosts.filter((h) => h.daemon && h.access === 'owner');
  const disk = useQueries({
    queries: daemonHosts.map((h) => resumableQueryOptions(h.id)),
  });
  const onDisk = new Map(daemonHosts.map((h, i) => [h.id, disk[i].data ?? []]));

  return (
    <Page>
      <SessionList hosts={hosts} sessions={sessions} onDisk={onDisk} />
    </Page>
  );
}
