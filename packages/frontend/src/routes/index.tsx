import { Page } from '@pi-aggregator/design/layouts';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/')({
  component: RouteComponent,
});

function RouteComponent() {
  const { me } = Route.useRouteContext();

  return (
    <Page>
      <p className="text-muted">
        Hi {me.name}. No sessions yet — connect a machine on the hosts page.
      </p>
    </Page>
  );
}
