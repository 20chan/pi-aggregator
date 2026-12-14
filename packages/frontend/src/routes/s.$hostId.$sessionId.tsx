import { Page } from '@pi-aggregator/design/layouts';
import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { sessionQueryOptions } from '#/components/queries';
import {
  AccessContext,
  Composer,
  ForkContext,
  QueuePanel,
  ResumeButton,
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
  const canDrive = summary.access !== 'read';
  const forkable = canDrive && stream.state?.daemon && stream.state.connected;

  return (
    <SessionBaseContext value={base}>
      <AccessContext value={summary.access}>
        <ForkContext value={forkable ? hostId : null}>
          <Page className="flex flex-col min-h-[calc(100dvh-var(--header-height))] pb-0">
            <SessionHeader
              summary={summary}
              state={stream.state}
              open={stream.open}
            />
            <SessionControls
              base={base}
              state={stream.state}
              access={summary.access}
            />
            <div className="flex-1">
              <Transcript stream={stream} />
            </div>
            <div className="sticky bottom-0 bg-bg pb-[env(safe-area-inset-bottom)] z-10">
              {canDrive && stream.state?.uiRequest && (
                <UiDialog
                  key={stream.state.uiRequest.id}
                  request={stream.state.uiRequest}
                />
              )}
              {stream.state && !stream.state.connected && (
                <ResumeButton summary={summary} />
              )}
              <QueuePanel base={base} queue={stream.queue} />
              <Composer
                key={base}
                base={base}
                state={stream.state}
                queueLength={stream.queue.length}
                access={summary.access}
              />
            </div>
          </Page>
        </ForkContext>
      </AccessContext>
    </SessionBaseContext>
  );
}
