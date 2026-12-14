import { Page } from '@pi-aggregator/design/layouts';
import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useMemo } from 'react';
import { sessionQueryOptions } from '#/components/queries';
import {
  AccessContext,
  Composer,
  ForkContext,
  PromptDrawer,
  PromptList,
  QueuePanel,
  ResumeButton,
  SessionBaseContext,
  SessionControls,
  SessionHeader,
  Transcript,
  UiDialog,
  useActiveBranch,
  useSessionStream,
} from '#/components/session';
import { sessionPath } from '#/lib/api';
import { promptsOf } from '#/lib/branch';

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
  const branch = useActiveBranch(stream);
  const prompts = useMemo(() => promptsOf(branch), [branch]);
  const busy = Boolean(stream.state?.live?.busy);

  return (
    <SessionBaseContext value={base}>
      <AccessContext value={summary.access}>
        <ForkContext value={forkable ? hostId : null}>
          <Page className="pb-0 xl:grid xl:grid-cols-[16rem_minmax(0,1fr)] xl:gap-4">
            <aside className="hidden xl:block">
              <div className="sticky top-(--header-height) max-h-[calc(100dvh-var(--header-height))] overflow-y-auto pb-2">
                <div className="font-bold uppercase text-sm border-b border-muted mb-1">
                  prompts ({prompts.length})
                </div>
                <PromptList prompts={prompts} busy={busy} />
              </div>
            </aside>
            <div className="flex flex-col min-h-[calc(100dvh-var(--header-height)-var(--layout-padding))] min-w-0">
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
                <Transcript stream={stream} branch={branch} />
              </div>
              <div className="sticky bottom-0 bg-bg pb-[env(safe-area-inset-bottom)] z-10">
                <div className="xl:hidden text-sm border-t border-muted/50 pt-0.5">
                  <PromptDrawer prompts={prompts} busy={busy} />
                </div>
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
            </div>
          </Page>
        </ForkContext>
      </AccessContext>
    </SessionBaseContext>
  );
}
