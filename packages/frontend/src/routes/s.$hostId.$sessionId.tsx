import { Page } from '@pi-aggregator/design/layouts';
import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { sessionQueryOptions } from '#/components/queries';
import {
  ArtifactContext,
  SessionHeader,
  Transcript,
  useSessionStream,
} from '#/components/session';
import { sessionPath } from '#/lib/api';

export const Route = createFileRoute('/s/$hostId/$sessionId')({
  component: RouteComponent,
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(
      sessionQueryOptions(params.hostId, params.sessionId),
    ),
});

function RouteComponent() {
  const { hostId, sessionId } = Route.useParams();
  const { data: summary } = useSuspenseQuery(
    sessionQueryOptions(hostId, sessionId),
  );
  const stream = useSessionStream(hostId, sessionId);
  const base = sessionPath(hostId, sessionId);

  return (
    <ArtifactContext value={(id) => `${base}/artifacts/${id}`}>
      <Page className="flex flex-col min-h-[calc(100dvh-var(--header-height))]">
        <SessionHeader
          summary={summary}
          state={stream.state}
          open={stream.open}
        />
        <div className="flex-1">
          <Transcript stream={stream} />
        </div>
      </Page>
    </ArtifactContext>
  );
}
