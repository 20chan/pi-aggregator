import type { QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router';
import { meQueryOptions } from '#/components/queries';
import { AppShell } from '#/components/shell';

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient;
}>()({
  // api() sends a 401 to /api/auth/login; the login page itself must not ask for /api/me.
  beforeLoad: async ({ context, location }) => {
    if (location.pathname === '/login') {
      return { me: null };
    }
    const me = await context.queryClient.ensureQueryData(meQueryOptions);
    return { me };
  },
  component: RootComponent,
});

function RootComponent() {
  const { me } = Route.useRouteContext();
  return (
    <AppShell me={me}>
      <Outlet />
    </AppShell>
  );
}
