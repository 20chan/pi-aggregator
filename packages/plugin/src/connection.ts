import { randomUUID } from 'node:crypto';
import {
  CLOSE_REVOKED,
  CLOSE_UNAUTHORIZED,
  type HostMessage,
  PROTOCOL_VERSION,
  type ServerMessage,
} from '@pi-aggregator/protocol';
import { type Config, loadConfig } from './config.ts';

const CONFIG_POLL_MS = 5000;

export type ConnectionStatus =
  'connecting' | 'connected' | 'offline' | 'unauthorized';

export interface ConnectionOptions {
  config: Config;
  piVersion: string;
  daemon?: boolean;
  managedBy?: string;
  onWelcome: () => void;
  onMessage: (message: ServerMessage) => void;
  onStatus?: (status: ConnectionStatus) => void;
}

/**
 * One outbound WebSocket to the aggregator with reconnect + backoff.
 * No outbox: after every reconnect the owner re-announces its sessions and the server's
 * `known` reply tells it which entries to resend, so nothing persistent is lost.
 */
export class Connection {
  readonly processId = randomUUID();
  private ws: WebSocket | null = null;
  private retry = 0;
  private timer: NodeJS.Timeout | null = null;
  private stopped = false;
  status: ConnectionStatus = 'connecting';
  private readonly options: ConnectionOptions;

  constructor(options: ConnectionOptions) {
    this.options = options;
  }

  start() {
    this.stopped = false;
    this.connect();
  }

  stop() {
    this.stopped = true;
    if (this.timer) {
      clearTimeout(this.timer);
    }
    this.ws?.close(1000, 'bye');
    this.ws = null;
  }

  get open() {
    return (
      this.ws?.readyState === WebSocket.OPEN && this.status === 'connected'
    );
  }

  send(message: HostMessage) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }

  private setStatus(status: ConnectionStatus) {
    this.status = status;
    this.options.onStatus?.(status);
  }

  /**
   * `/pimux login` in any pi here saves the config file every pi on the machine reads: a new token
   * (paired again) or a new server address. Picked up before each reconnect.
   */
  private async adoptSavedConfig() {
    const saved = await loadConfig();
    const changed =
      saved !== null &&
      (saved.url !== this.options.config.url ||
        saved.token !== this.options.config.token);
    if (changed) {
      this.options.config = saved;
    }
    return changed;
  }

  /** Token revoked: wait until the machine is paired again. */
  private waitForNewToken() {
    this.timer = setTimeout(async () => {
      const changed = await this.adoptSavedConfig();
      if (this.stopped) {
        return;
      }
      if (changed) {
        this.connect();
      } else {
        this.waitForNewToken();
      }
    }, CONFIG_POLL_MS);
  }

  private connect() {
    const url = new URL('/ws/host', this.options.config.url);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    this.setStatus('connecting');

    const ws = new WebSocket(url);
    this.ws = ws;
    ws.onopen = () => {
      this.send({
        type: 'hello',
        token: this.options.config.token,
        protocol: PROTOCOL_VERSION,
        processId: this.processId,
        hostName: this.options.config.hostName,
        piVersion: this.options.piVersion,
        daemon: this.options.daemon,
        managedBy: this.options.managedBy,
      });
    };
    ws.onmessage = (e) => {
      let message: ServerMessage;
      try {
        message = JSON.parse(String(e.data)) as ServerMessage;
      } catch {
        return;
      }
      if (message.type === 'welcome') {
        this.retry = 0;
        this.setStatus('connected');
        this.options.onWelcome();
        return;
      }
      this.options.onMessage(message);
    };
    ws.onclose = (e) => {
      if (this.ws !== ws) {
        return;
      }
      this.ws = null;
      if (e.code === CLOSE_UNAUTHORIZED || e.code === CLOSE_REVOKED) {
        this.setStatus('unauthorized');
        this.waitForNewToken();
        return;
      }
      this.setStatus('offline');
      if (!this.stopped) {
        const delay = Math.min(30_000, 1000 * 2 ** this.retry++);
        this.timer = setTimeout(
          async () => {
            await this.adoptSavedConfig();
            if (!this.stopped) {
              this.connect();
            }
          },
          delay * (0.5 + Math.random() / 2),
        );
      }
    };
    ws.onerror = () => {
      // onclose follows and schedules the retry
    };
  }
}
