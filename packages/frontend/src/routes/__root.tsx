import { RootLayout } from '@pi-aggregator/design/layouts';
import type { QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router';
import { Bot } from 'lucide-react';
import { meQueryOptions } from '#/components/queries';
import { navs } from '#/lib/navs';

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient;
}>()({
  // api() redirects to the OIDC login on 401.
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.ensureQueryData(meQueryOptions);
    return { me };
  },
  component: RootComponent,
});

function RootComponent() {
  return (
    <RootLayout
      header={{ title: 'pi aggregator', Icon: Bot }}
      nav={{ items: navs }}
    >
      <Outlet />
    </RootLayout>
  );
}
