import { Box } from '@pi-aggregator/design/components';
import { Page } from '@pi-aggregator/design/layouts';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { InviteBox } from '#/components/admin/InviteBox';
import { MembersBox } from '#/components/admin/MembersBox';
import { RetentionBox } from '#/components/admin/RetentionBox';
import { authConfigQueryOptions, meQueryOptions } from '#/components/queries';
import { SettingsTabs } from '#/components/settings/SettingsTabs';

export const Route = createFileRoute('/settings_/admin')({
  component: RouteComponent,
});

function RouteComponent() {
  const me = useSuspenseQuery(meQueryOptions).data;
  const config = useQuery(authConfigQueryOptions).data;

  return (
    <Page className="space-y-(--layout-gap) max-w-3xl">
      <SettingsTabs active="admin" />
      {me.role === 'admin' ? (
        <>
          <MembersBox />
          {config?.password && <InviteBox />}
          <RetentionBox />
        </>
      ) : (
        <Box>
          <p className="text-muted">Only admins can see this page.</p>
        </Box>
      )}
    </Page>
  );
}
