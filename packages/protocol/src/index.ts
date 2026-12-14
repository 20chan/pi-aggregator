// Wire protocol between pi hosts (plugin, host daemon) and Aggregator.Api: JSON text frames over one WebSocket.
// Mirrored on the server in Sockets/HostSocket.cs; keep both in sync.

export const PROTOCOL_VERSION = 1;

/** WebSocket close codes the server uses; the plugin stops reconnecting on these. */
export const CLOSE_UNAUTHORIZED = 4401;
export const CLOSE_REVOKED = 4403;

/** A pi session entry as stored in the session JSONL (`docs/session-format.md`). Opaque to the protocol. */
export interface PiEntry {
  type: string;
  id: string;
  parentId: string | null;
  timestamp: string;
  [key: string]: unknown;
}

export interface SessionInfo {
  /** pi session id (session header id). */
  id: string;
  cwd: string;
  /** Session header timestamp (ISO). */
  createdAt?: string;
  /** pi's session name (`/name`); null when it has none. */
  name?: string | null;
  /** First user message, truncated: a list label when the session has no name. */
  title?: string;
  /** `provider/modelId` */
  model?: string;
  thinking?: string;
  leafId?: string | null;
  /** Set for pi-subagents children: the parent's pi session id. */
  parentSessionId?: string;
  runId?: string;
  /** Children are tailed from disk and cannot be driven. */
  readOnly?: boolean;
}

export interface QueuedPrompt {
  mode: 'steer' | 'followUp';
  text: string;
}

export interface LiveState {
  busy: boolean;
  /** pi's steer/follow-up queue is not empty. */
  pending: boolean;
  /**
   * pi's queue, the same one its TUI shows. Reconstructed by the plugin from input and delivery
   * events (extensions can't read it directly), so treat it as a display, not a source of truth.
   */
  queue?: QueuedPrompt[];
  /** pi waits on a dialog only the terminal (or the host daemon) can answer. */
  waitingUi: { kind: string; title?: string } | null;
}

export interface ToolProgress {
  toolCallId: string;
  toolName: string;
  args?: unknown;
  partialResult?: unknown;
  done?: boolean;
  isError?: boolean;
}

export type PromptContent =
  | { type: 'text'; text: string }
  | { type: 'image'; data: string; mimeType: string };

export interface ModelOption {
  /** `provider/modelId` */
  id: string;
  name: string;
  reasoning: boolean;
}

/** host → server */
export type HostMessage =
  | {
      type: 'hello';
      token: string;
      protocol: number;
      processId: string;
      hostName: string;
      piVersion: string;
      /** The `pi-agg host` daemon itself. */
      daemon?: boolean;
      /** Set by a pi process the daemon started: that daemon's processId. Its dialogs go through the daemon. */
      managedBy?: string;
    }
  | { type: 'session'; session: SessionInfo; state?: LiveState }
  | { type: 'entries'; sessionId: string; entries: PiEntry[] }
  | {
      type: 'state';
      sessionId: string;
      state: LiveState;
      leafId?: string | null;
      model?: string;
      thinking?: string;
      name?: string | null;
      title?: string;
    }
  | {
      type: 'delta';
      sessionId: string;
      /** Partial assistant message while it streams; null clears it. */
      message?: unknown;
      tool?: ToolProgress;
    }
  | { type: 'ended'; sessionId: string }
  | {
      type: 'result';
      reqId: string;
      ok: boolean;
      data?: unknown;
      error?: string;
    }
  | { type: 'ui_request'; sessionId: string; request: UiRequest }
  | { type: 'ui_closed'; sessionId: string; requestId: string };

/** server → host */
export type ServerMessage =
  | { type: 'welcome'; hostId: string; hostName: string }
  | { type: 'known'; sessionId: string; entryIds: string[] }
  | {
      type: 'prompt';
      reqId: string;
      sessionId: string;
      content: PromptContent[];
      deliverAs?: 'steer' | 'followUp';
    }
  | { type: 'abort'; reqId: string; sessionId: string }
  | { type: 'compact'; reqId: string; sessionId: string }
  /** Like `/name` in pi; an empty name clears it. */
  | { type: 'setName'; reqId: string; sessionId: string; name: string }
  | { type: 'setModel'; reqId: string; sessionId: string; model: string }
  | { type: 'setThinking'; reqId: string; sessionId: string; level: string }
  | { type: 'listModels'; reqId: string; sessionId: string }
  | { type: 'readFile'; reqId: string; sessionId: string; path: string }
  // host daemon (M5)
  | { type: 'listResumable'; reqId: string }
  /** Result data: `ImportedSession`. */
  | { type: 'readSession'; reqId: string; file: string }
  /** `force` skips the check for another pi process that may have the session open. */
  | {
      type: 'spawn';
      reqId: string;
      cwd: string;
      sessionFile?: string;
      force?: boolean;
    }
  | { type: 'stop'; reqId: string; sessionId: string }
  /** Daemon sessions only (RPC `clear_queue`). Result data: `{ steering: string[]; followUp: string[] }`. */
  | { type: 'clearQueue'; reqId: string; sessionId: string }
  | { type: 'fork'; reqId: string; sessionId: string; entryId: string }
  | {
      type: 'ui_response';
      reqId: string;
      sessionId: string;
      requestId: string;
      response: UiResponse;
    };

/** pi RPC `extension_ui_request` dialogs (docs/rpc-extension-ui.md), forwarded by the host daemon. */
export interface UiRequest {
  id: string;
  method: 'select' | 'confirm' | 'input' | 'editor';
  title?: string;
  message?: string;
  options?: string[];
  placeholder?: string;
  prefill?: string;
}

export type UiResponse =
  { value: string } | { confirmed: boolean } | { cancelled: true };

/** `result.data` of `spawn`; `fork` adds the text of the forked message. */
export interface SpawnResult {
  sessionId: string;
  text?: string;
}

export interface ResumableSession {
  file: string;
  id: string;
  cwd: string;
  /** First user message, truncated. */
  title?: string;
  /** Session header timestamp (ISO). */
  createdAt?: string;
  /** File mtime: the last time pi wrote to the session. */
  modifiedAt: string;
  /** User prompts in the file ("traces"). */
  prompts: number;
}

/** A closed session read from disk, to mirror without starting pi. */
export interface ImportedSession {
  session: SessionInfo;
  entries: PiEntry[];
}

/** In a spawn error: another pi may have the session open; the web offers to resume with `force`. */
export const MAYBE_OPEN = 'may have this session open';

export const MAX_FRAME_BYTES = 32 * 1024 * 1024;
export const MAX_READ_FILE_BYTES = 20 * 1024 * 1024;
