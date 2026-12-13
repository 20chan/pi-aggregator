import { Page } from '@pi-aggregator/design/layouts';
import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { hostsQueryOptions, sessionsQueryOptions } from '#/components/queries';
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

  return (
    <Page>
      <SessionList hosts={hosts} sessions={sessions} />
    </Page>
  );
}
