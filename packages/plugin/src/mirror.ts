import type {
  ExtensionAPI,
  ExtensionContext,
} from '@earendil-works/pi-coding-agent';
import type {
  HostMessage,
  LiveState,
  ModelOption,
  PiEntry,
  PromptContent,
  ServerMessage,
  SessionInfo,
} from '@pi-aggregator/protocol';
import { readFileContent } from './files.ts';
import { QueueTracker } from './queue.ts';
import {
  chunkEntries,
  sanitizeEntry,
  stripImages,
  toolText,
} from './sanitize.ts';

const FRAME_BYTES = 4 * 1024 * 1024;
const DELTA_MS = 120;
const THINKING_LEVELS = ['off', 'minimal', 'low', 'medium', 'high', 'xhigh'];

type Model = NonNullable<ExtensionContext['model']>;

export class Mirror {
  private sent = new Set<string>();
  private known = false;
  private lastState = '';
  private waitingUi: LiveState['waitingUi'] = null;
  private model: Model | undefined;
  private title: string | undefined;
  private readonly queue = new QueueTracker();
  private deltaTimer: NodeJS.Timeout | null = null;
  private pendingDelta: unknown;
  private toolTimers = new Map<string, NodeJS.Timeout>();
  private readonly pi: ExtensionAPI;
  private readonly ctx: ExtensionContext;
  private readonly send: (message: HostMessage) => void;

  constructor(
    pi: ExtensionAPI,
    ctx: ExtensionContext,
    send: (message: HostMessage) => void,
  ) {
    this.pi = pi;
    this.ctx = ctx;
    this.send = send;
    this.model = ctx.model;
  }

  get sessionId() {
    return this.ctx.sessionManager.getSessionId();
  }

  info(): SessionInfo {
    const sm = this.ctx.sessionManager;
    return {
      id: sm.getSessionId(),
      cwd: sm.getCwd(),
      createdAt: sm.getHeader()?.timestamp,
      name: this.pi.getSessionName() ?? null,
      title: this.findTitle(),
      model: this.modelId(),
      thinking: this.pi.getThinkingLevel(),
      leafId: sm.getLeafId(),
    };
  }

  /** (Re)announce after every (re)connect; the server answers with `known`. */
  announce() {
    this.known = false;
    this.lastState = '';
    this.send({ type: 'session', session: this.info(), state: this.state() });
  }

  onKnown(entryIds: string[]) {
    this.sent = new Set(entryIds);
    this.known = true;
    this.tick();
  }

  ended() {
    this.send({ type: 'ended', sessionId: this.sessionId });
  }

  /** Called after any event and on an interval: pushes new entries and changed state. */
  tick() {
    if (!this.known) {
      return;
    }
    const entries =
      this.ctx.sessionManager.getEntries() as unknown as PiEntry[];
    if (entries.length !== this.sent.size) {
      const fresh = entries.filter((e) => !this.sent.has(e.id));
      for (const chunk of chunkEntries(fresh.map(sanitizeEntry), FRAME_BYTES)) {
        this.send({
          type: 'entries',
          sessionId: this.sessionId,
          entries: chunk,
        });
      }
      for (const e of fresh) {
        this.sent.add(e.id);
      }
    }

    const state = this.state();
    const info = this.info();
    const snapshot = JSON.stringify([state, info]);
    if (snapshot !== this.lastState) {
      this.lastState = snapshot;
      this.send({
        type: 'state',
        sessionId: this.sessionId,
        state,
        leafId: info.leafId,
        model: info.model,
        thinking: info.thinking,
        name: info.name,
        title: info.title,
      });
    }
  }

  onInput(text: string, behavior: 'steer' | 'followUp' | undefined) {
    this.queue.onInput(text, behavior);
    this.tick();
  }

  onMessageStart(message: unknown) {
    if ((message as { role?: string })?.role === 'user') {
      this.queue.onUserMessage();
      this.tick();
    }
  }

  setWaitingUi(waitingUi: LiveState['waitingUi']) {
    this.waitingUi = waitingUi;
    this.tick();
  }

  setModel(model: Model) {
    this.model = model;
    this.tick();
  }

  onMessageUpdate(message: unknown) {
    this.pendingDelta = message;
    this.deltaTimer ??= setTimeout(() => {
      this.deltaTimer = null;
      this.send({
        type: 'delta',
        sessionId: this.sessionId,
        message: stripImages(this.pendingDelta),
      });
    }, DELTA_MS);
  }

  onMessageEnd() {
    if (this.deltaTimer) {
      clearTimeout(this.deltaTimer);
      this.deltaTimer = null;
    }
    this.tick();
    this.send({ type: 'delta', sessionId: this.sessionId, message: null });
  }

  onToolStart(toolCallId: string, toolName: string, args: unknown) {
    this.send({
      type: 'delta',
      sessionId: this.sessionId,
      tool: { toolCallId, toolName, args },
    });
  }

  onToolUpdate(toolCallId: string, toolName: string, partialResult: unknown) {
    if (this.toolTimers.has(toolCallId)) {
      return;
    }
    this.toolTimers.set(
      toolCallId,
      setTimeout(() => {
        this.toolTimers.delete(toolCallId);
        this.send({
          type: 'delta',
          sessionId: this.sessionId,
          tool: {
            toolCallId,
            toolName,
            partialResult: { text: toolText(partialResult) },
          },
        });
      }, DELTA_MS * 4),
    );
  }

  onToolEnd(toolCallId: string, toolName: string, isError: boolean) {
    clearTimeout(this.toolTimers.get(toolCallId));
    this.toolTimers.delete(toolCallId);
    this.send({
      type: 'delta',
      sessionId: this.sessionId,
      tool: { toolCallId, toolName, done: true, isError },
    });
  }

  stop() {
    if (this.deltaTimer) {
      clearTimeout(this.deltaTimer);
    }
    for (const timer of this.toolTimers.values()) {
      clearTimeout(timer);
    }
  }

  /** Executes one web command. The return value becomes `result.data`; throwing becomes `result.error`. */
  async handle(message: ServerMessage): Promise<unknown> {
    switch (message.type) {
      case 'prompt': {
        const content = toContent(message.content);
        const deliverAs =
          message.deliverAs ?? (this.ctx.isIdle() ? undefined : 'steer');
        this.pi.sendUserMessage(content, {
          deliverAs,
          expandPromptTemplates: true,
        });
        setTimeout(() => this.tick(), 50);
        return { delivered: deliverAs ?? 'started' };
      }
      case 'abort':
        this.ctx.abort();
        return null;
      case 'setName':
        this.pi.setSessionName(message.name);
        this.tick();
        return null;
      case 'compact':
        this.ctx.compact();
        return null;
      case 'setModel': {
        const slash = message.model.indexOf('/');
        const model = this.ctx.modelRegistry.find(
          message.model.slice(0, slash),
          message.model.slice(slash + 1),
        );
        if (!model) {
          throw new Error(`unknown model ${message.model}`);
        }
        if (!(await this.pi.setModel(model))) {
          throw new Error(`no credentials for ${message.model}`);
        }
        this.setModel(model);
        return null;
      }
      case 'setThinking':
        if (!THINKING_LEVELS.includes(message.level)) {
          throw new Error(`unknown thinking level ${message.level}`);
        }
        this.pi.setThinkingLevel(
          message.level as Parameters<ExtensionAPI['setThinkingLevel']>[0],
        );
        this.tick();
        return null;
      case 'listModels':
        return {
          models: this.ctx.modelRegistry.getAvailable().map(
            (m): ModelOption => ({
              id: `${m.provider}/${m.id}`,
              name: m.name,
              reasoning: Boolean(m.reasoning),
            }),
          ),
          thinkingLevels: THINKING_LEVELS,
        };
      case 'readFile':
        return await readFileContent(
          this.ctx.sessionManager.getCwd(),
          message.path,
        );
      default:
        throw new Error(`unsupported command ${message.type}`);
    }
  }

  private findTitle() {
    if (this.title === undefined) {
      for (const entry of this.ctx.sessionManager.getEntries()) {
        const text =
          entry.type === 'message' ? firstUserText(entry.message) : undefined;
        if (text) {
          this.title = text;
          break;
        }
      }
    }
    return this.title;
  }

  private modelId() {
    return this.model ? `${this.model.provider}/${this.model.id}` : undefined;
  }

  private state(): LiveState {
    const pending = this.ctx.hasPendingMessages();
    this.queue.sync(pending);
    return {
      busy: !this.ctx.isIdle(),
      pending,
      queue: this.queue.list,
      waitingUi: this.waitingUi,
    };
  }
}

export function firstUserText(message: unknown): string | undefined {
  const m = message as { role?: string; content?: unknown };
  if (m?.role !== 'user') {
    return undefined;
  }
  const text =
    typeof m.content === 'string'
      ? m.content
      : Array.isArray(m.content)
        ? m.content
            .filter((c: { type?: string }) => c?.type === 'text')
            .map((c: { text?: string }) => c.text ?? '')
            .join(' ')
        : '';
  const line = text.replace(/\s+/g, ' ').trim();
  return line ? line.slice(0, 80) : undefined;
}

function toContent(content: PromptContent[]) {
  if (content.every((c) => c.type === 'text')) {
    return content.map((c) => c.text).join('\n');
  }
  return content;
}
