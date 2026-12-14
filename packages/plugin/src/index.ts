import { hostname } from 'node:os';
import { fileURLToPath } from 'node:url';
import type {
  ExtensionAPI,
  ExtensionContext,
} from '@earendil-works/pi-coding-agent';
import { VERSION } from '@earendil-works/pi-coding-agent';
import type { ServerMessage } from '@pi-aggregator/protocol';
import { ChildTailer } from './children.ts';
import {
  type Config,
  configPath,
  deleteConfig,
  loadConfig,
  pair,
  saveConfig,
} from './config.ts';
import { Connection, type ConnectionStatus } from './connection.ts';
import { Mirror } from './mirror.ts';

const TICK_MS = 1000;

/** Connection + mirror for the current session runtime. Replaced on every session_start. */
class Runtime {
  readonly connection: Connection;
  readonly mirror: Mirror;
  readonly children: ChildTailer | null;
  private interval: NodeJS.Timeout;
  private readonly ctx: ExtensionContext;

  constructor(pi: ExtensionAPI, ctx: ExtensionContext, config: Config) {
    this.ctx = ctx;
    this.connection = new Connection({
      config,
      piVersion: VERSION,
      managedBy: process.env.PI_AGG_DAEMON,
      onWelcome: () => {
        this.mirror.announce();
        this.children?.start();
      },
      onMessage: (message) => void this.onMessage(message),
      onStatus: (status) => this.showStatus(status),
    });
    this.mirror = new Mirror(pi, ctx, (m) => this.connection.send(m));
    const sessionFile = ctx.sessionManager.getSessionFile();
    this.children = sessionFile
      ? new ChildTailer(sessionFile, this.mirror.sessionId, (m) =>
          this.connection.send(m),
        )
      : null;
    // Safety net for changes no event announces (e.g. terminal input queued during a run).
    this.interval = setInterval(() => {
      this.mirror.tick();
      this.mirror.dispatch();
    }, TICK_MS);
    this.interval.unref();
  }

  start() {
    this.connection.start();
  }

  stop() {
    clearInterval(this.interval);
    this.children?.stop();
    this.mirror.ended();
    this.mirror.stop();
    this.connection.stop();
    this.showStatus(undefined);
  }

  private async onMessage(message: ServerMessage) {
    if (message.type === 'known') {
      if (message.sessionId === this.mirror.sessionId) {
        this.mirror.onKnown(message.entryIds);
      } else {
        this.children?.onKnown(message.sessionId, message.entryIds);
      }
      return;
    }
    if (!('reqId' in message)) {
      return;
    }
    try {
      if (
        'sessionId' in message &&
        message.sessionId !== this.mirror.sessionId
      ) {
        throw new Error('session is not running in this pi process');
      }
      const data = await this.mirror.handle(message);
      this.connection.send({
        type: 'result',
        reqId: message.reqId,
        ok: true,
        data,
      });
    } catch (e) {
      this.connection.send({
        type: 'result',
        reqId: message.reqId,
        ok: false,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }

  private showStatus(status: ConnectionStatus | undefined) {
    if (!this.ctx.hasUI) {
      return;
    }
    const text: Record<ConnectionStatus, string> = {
      connecting: 'agg …',
      connected: 'agg ●',
      offline: 'agg ○',
      unauthorized: 'agg ✗ (run /agg login)',
    };
    this.ctx.ui.setStatus('agg', status && text[status]);
  }
}

export default function aggregator(pi: ExtensionAPI) {
  // pi-subagents children: the parent's plugin tails their session files instead (PLAN §2.2).
  if (process.env.PI_SUBAGENT_CHILD) {
    return;
  }
  // The daemon loads its own copy with -e; a globally installed copy would mirror the session twice.
  const only = process.env.PI_AGG_PLUGIN;
  if (only && only !== fileURLToPath(import.meta.url)) {
    return;
  }

  let runtime: Runtime | null = null;

  async function start(ctx: ExtensionContext) {
    runtime?.stop();
    runtime = null;
    const config = await loadConfig();
    if (config) {
      runtime = new Runtime(pi, ctx, config);
      runtime.start();
    }
  }

  pi.registerCommand('agg', {
    description: 'pi-aggregator: login [url] | logout | status | dequeue',
    getArgumentCompletions: (prefix) =>
      ['login', 'logout', 'status', 'dequeue']
        .filter((c) => c.startsWith(prefix))
        .map((c) => ({ value: c, label: c })),
    handler: async (args, ctx) => {
      const [command = 'status', ...rest] = args.trim().split(/\s+/);
      switch (command) {
        case 'login': {
          const url =
            rest[0] ??
            (await ctx.ui.input('Aggregator URL', 'https://agg.example.com'));
          if (!url) {
            return;
          }
          // Asked interactively so the code doesn't end up in command history.
          const code = await ctx.ui.input(
            `Pairing code (${new URL(url).origin}/hosts → Connect a machine)`,
            'XXXX-XXXX',
          );
          if (!code) {
            return;
          }
          try {
            const config = await pair(url, code, hostname());
            await saveConfig(config);
            ctx.ui.notify(
              `Paired as "${config.hostName}". Token saved to ${configPath()}`,
              'info',
            );
            await start(ctx);
          } catch (e) {
            ctx.ui.notify(
              `Pairing failed: ${e instanceof Error ? e.message : e}`,
              'error',
            );
          }
          return;
        }
        case 'dequeue': {
          const n = runtime?.mirror.dequeueToEditor() ?? 0;
          ctx.ui.notify(
            n
              ? `${n} follow-up(s) moved to the editor.`
              : 'No queued follow-ups.',
            'info',
          );
          return;
        }
        case 'logout':
          runtime?.stop();
          runtime = null;
          await deleteConfig();
          ctx.ui.notify(
            'Logged out. Revoke the host on the web /hosts page too.',
            'info',
          );
          return;
        default: {
          const config = await loadConfig();
          ctx.ui.notify(
            config
              ? `${config.hostName} → ${config.url}: ${runtime?.connection.status ?? 'stopped'}`
              : 'Not paired. Run /agg login <url>.',
            'info',
          );
        }
      }
    },
  });

  pi.on('session_start', async (_event, ctx) => {
    await start(ctx);
  });
  pi.on('session_shutdown', () => {
    runtime?.stop();
    runtime = null;
  });

  const tick = () => runtime?.mirror.tick();
  pi.on('agent_end', tick);
  pi.on('agent_settled', (event) => runtime?.mirror.onSettled(event.aborted));
  pi.on('agent_start', () => runtime?.mirror.onRunStart());
  pi.on('turn_end', tick);
  pi.on('input', (event) =>
    runtime?.mirror.onInput(
      event.text,
      event.images,
      event.streamingBehavior,
      event.source,
    )
      ? { action: 'handled' as const }
      : undefined,
  );
  pi.on('message_start', (event) =>
    runtime?.mirror.onMessageStart(event.message),
  );
  pi.on('session_compact', tick);
  pi.on('session_tree', tick);
  pi.on('session_info_changed', tick);
  pi.on('thinking_level_select', tick);
  pi.on('model_select', (event) => runtime?.mirror.setModel(event.model));
  pi.on('message_update', (event) =>
    runtime?.mirror.onMessageUpdate(event.message),
  );
  pi.on('message_end', () => runtime?.mirror.onMessageEnd());
  pi.on('tool_execution_start', (event) => {
    if (!event.parentToolCallId) {
      runtime?.mirror.onToolStart(event.toolCallId, event.toolName, event.args);
    }
  });
  pi.on('tool_execution_update', (event) => {
    if (!event.parentToolCallId) {
      runtime?.mirror.onToolUpdate(
        event.toolCallId,
        event.toolName,
        event.partialResult,
      );
    }
  });
  pi.on('tool_execution_end', (event) => {
    if (!event.parentToolCallId) {
      runtime?.mirror.onToolEnd(
        event.toolCallId,
        event.toolName,
        event.isError,
      );
    }
  });
  pi.on('ui_prompt_start', (event) =>
    runtime?.mirror.setWaitingUi({ kind: event.kind, title: event.title }),
  );
  pi.on('ui_prompt_end', () => runtime?.mirror.setWaitingUi(null));
}
