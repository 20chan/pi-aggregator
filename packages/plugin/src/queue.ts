import type { QueuedPrompt } from '@pi-aggregator/protocol';

/** The `input` event fires before pi queues the prompt, so a just-seen item may not be pending yet. */
const GRACE_MS = 2000;

/**
 * Mirror of pi's steer/follow-up queue. Extensions can't read it, but every prompt goes through the
 * `input` event (terminal, RPC and extension alike) and every delivery starts a user message.
 */
export class QueueTracker {
  private items: (QueuedPrompt & { at: number })[] = [];

  onInput(
    text: string,
    behavior: QueuedPrompt['mode'] | undefined,
    now = Date.now(),
  ) {
    if (behavior) {
      this.items.push({ mode: behavior, text, at: now });
    }
  }

  /** pi delivers steering before follow-ups, oldest first. */
  onUserMessage() {
    if (this.items.length > 0) {
      const steer = this.items.findIndex((item) => item.mode === 'steer');
      this.items.splice(Math.max(steer, 0), 1);
    }
  }

  /** Nothing pending in pi means the queue was delivered or cleared (Esc / dequeue in the TUI). */
  sync(pending: boolean, now = Date.now()) {
    if (!pending) {
      this.items = this.items.filter((item) => now - item.at < GRACE_MS);
    }
  }

  get list(): QueuedPrompt[] {
    return this.items.map(({ mode, text }) => ({ mode, text }));
  }
}
