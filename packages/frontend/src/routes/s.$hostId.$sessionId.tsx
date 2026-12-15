import { Page } from '@pi-aggregator/design/layouts';
import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useMemo } from 'react';
import { PaneDivider, usePaneWidth } from '#/components/PaneDivider';
import { sessionQueryOptions } from '#/components/queries';
import {
  AccessContext,
  ArtifactsDrawer,
  Composer,
  ForkContext,
  PromptDrawer,
  PromptList,
  SessionBar,
  SessionBaseContext,
  Transcript,
  UiDialog,
  useActiveBranch,
  useSessionStream,
  WorkingBar,
} from '#/components/session';
import { sessionPath } from '#/lib/api';
import { allPrompts } from '#/lib/branch';
import { sessionLabel } from '#/lib/utils';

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
  const [paneWidth, setPaneWidth, resetPaneWidth] = usePaneWidth(
    'prompts',
    256,
  );
  const forkable = canDrive && stream.state?.daemon && stream.state.connected;
  const branch = useActiveBranch(stream);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the stream mutates; version marks changes
  const prompts = useMemo(
    () => allPrompts(branch, stream.prompts.values(), stream.oldestSeq),
    [branch, stream.version],
  );
  const loadPrompt = async (entryId: string) => {
    const row = stream.prompts.get(entryId);
    if (row) {
      await stream.loadFrom(row.seq);
    }
  };
  const busy = Boolean(stream.state?.live?.busy);
  const label = sessionLabel(stream.state ?? summary);
  useEffect(() => {
    document.title = `${busy ? '● ' : ''}${label} · pi aggregator`;
    return () => {
      document.title = 'pi aggregator';
    };
  }, [busy, label]);

  return (
    <SessionBaseContext value={base}>
      <AccessContext value={summary.access}>
        <ForkContext value={forkable ? hostId : null}>
          <Page
            style={{ '--pane-width': `${paneWidth}px` } as React.CSSProperties}
            // No top padding: the bar sits on the header line whether or not it is stuck.
            className="py-0 xl:grid xl:grid-cols-[var(--pane-width)_auto_minmax(0,1fr)] xl:content-start"
          >
            <SessionBar
              summary={summary}
              state={stream.state}
              open={stream.open}
              base={base}
              access={summary.access}
              // Its line runs edge to edge, like the prompt panel below it.
              className="xl:col-span-3 xl:-mx-(--layout-padding) xl:px-(--layout-padding)"
            />
            <aside className="hidden xl:block -ml-(--layout-padding)">
              <div className="sticky top-[calc(var(--header-height)+var(--session-bar-height))] h-[calc(100dvh-var(--header-height)-var(--session-bar-height))] overflow-y-auto pb-2">
                <div className="sticky top-0 z-10 bg-bg font-bold uppercase text-sm px-(--layout-padding) py-0.5 border-b border-muted mb-1">
                  prompts ({prompts.length})
                </div>
                <PromptList prompts={prompts} busy={busy} load={loadPrompt} />
              </div>
            </aside>
            <PaneDivider
              label="resize prompt list"
              width={paneWidth}
              onResize={setPaneWidth}
              onReset={resetPaneWidth}
              className="max-xl:hidden"
            />
            <div className="flex flex-col min-h-[calc(100dvh-var(--header-height)-var(--session-bar-height))] min-w-0 pt-2">
              <div className="flex-1">
                <Transcript stream={stream} branch={branch} prompts={prompts} />
              </div>
              <div
                data-composer
                className="sticky bottom-0 bg-bg pb-[env(safe-area-inset-bottom)] z-10"
              >
                <div className="flex flex-row items-center gap-3 border-t border-muted/50 pt-0.5">
                  <WorkingBar busy={busy} since={prompts.at(-1)?.startedAt} />
                  <span className="xl:hidden text-sm">
                    <PromptDrawer
                      prompts={prompts}
                      busy={busy}
                      load={loadPrompt}
                    />
                  </span>
                  <span className="text-sm">
                    <ArtifactsDrawer
                      canFetch={
                        summary.access === 'owner' &&
                        Boolean(stream.state?.connected)
                      }
                    />
                  </span>
                </div>
                {canDrive && stream.state?.uiRequest && (
                  <UiDialog
                    key={stream.state.uiRequest.id}
                    request={stream.state.uiRequest}
                  />
                )}
                <Composer
                  key={base}
                  base={base}
                  state={stream.state}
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
