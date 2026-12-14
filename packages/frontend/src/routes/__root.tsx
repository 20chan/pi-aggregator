import { RootLayout } from '@pi-aggregator/design/layouts';
import type { QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router';
import { Bot } from 'lucide-react';
import { meQueryOptions } from '#/components/queries';
import { logout } from '#/lib/api';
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
  const { me } = Route.useRouteContext();
  return (
    <RootLayout
      header={{ title: 'pi aggregator', Icon: Bot }}
      nav={{
        items: navs,
        footer: (
          <div className="flex flex-row items-center gap-2 py-1 text-sm min-w-0">
            <span className="min-w-0 truncate" title={me.email}>
              {me.name}
            </span>
            <button
              type="button"
              className="ml-auto shrink-0 text-muted underline cursor-pointer hover:text-fg"
              onClick={() => void logout().then(() => location.assign('/'))}
            >
              log out
            </button>
          </div>
        ),
      }}
    >
      <Outlet />
    </RootLayout>
  );
}
