import { Page } from '@pi-aggregator/design/layouts';
import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { sessionQueryOptions } from '#/components/queries';
import {
  Composer,
  ForkContext,
  QueuePanel,
  SessionBaseContext,
  SessionControls,
  SessionHeader,
  Transcript,
  UiDialog,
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
  const forkable = stream.state?.daemon && stream.state.connected;

  return (
    <SessionBaseContext value={base}>
      <ForkContext value={forkable ? hostId : null}>
        <Page className="flex flex-col min-h-[calc(100dvh-var(--header-height))] pb-0">
          <SessionHeader
            summary={summary}
            state={stream.state}
            open={stream.open}
          />
          <SessionControls base={base} state={stream.state} />
          <div className="flex-1">
            <Transcript stream={stream} />
          </div>
          <div className="sticky bottom-0 bg-bg pb-[env(safe-area-inset-bottom)] z-10">
            {stream.state?.uiRequest && (
              <UiDialog
                key={stream.state.uiRequest.id}
                request={stream.state.uiRequest}
              />
            )}
            <QueuePanel base={base} queue={stream.queue} />
            <Composer
              key={base}
              base={base}
              state={stream.state}
              queueLength={stream.queue.length}
            />
          </div>
        </Page>
      </ForkContext>
    </SessionBaseContext>
  );
}
