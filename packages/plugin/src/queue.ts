import type { PromptContent, QueuedPrompt } from '@pi-aggregator/protocol';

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

export interface FollowUp {
  id: string;
  content: PromptContent[];
}

const textOf = (content: PromptContent[]) =>
  content.flatMap((c) => (c.type === 'text' ? [c.text] : [])).join('\n');

/**
 * Follow-ups held by the plugin instead of pi (D33): pi's queue can't be edited by extensions, so
 * the plugin keeps follow-ups itself and hands the next one to pi when a run settles.
 */
export class FollowUpQueue {
  items: FollowUp[] = [];
  /** After a stop, like pi's own queue: nothing is sent until another run has happened. */
  paused = false;
  private seq = 0;

  add(content: PromptContent[]) {
    const item = { id: `f${++this.seq}`, content };
    this.items.push(item);
    return item;
  }

  /** Replaces the text and keeps attached images. */
  edit(id: string, text: string) {
    const item = this.find(id);
    item.content = [
      ...(text.trim() ? [{ type: 'text' as const, text }] : []),
      ...item.content.filter((c) => c.type !== 'text'),
    ];
    if (item.content.length === 0) {
      this.remove(id);
    }
  }

  remove(id: string) {
    const item = this.find(id);
    this.items = this.items.filter((i) => i !== item);
    return item;
  }

  move(id: string, delta: -1 | 1) {
    const from = this.items.indexOf(this.find(id));
    const to = from + delta;
    if (to >= 0 && to < this.items.length) {
      [this.items[from], this.items[to]] = [this.items[to], this.items[from]];
    }
  }

  take() {
    const items = this.items;
    this.items = [];
    return items;
  }

  shift() {
    return this.items.shift();
  }

  get list(): QueuedPrompt[] {
    return this.items.map((i) => ({
      mode: 'followUp',
      text: textOf(i.content),
      id: i.id,
      images: i.content.filter((c) => c.type === 'image').length || undefined,
    }));
  }

  static text = textOf;

  private find(id: string) {
    const item = this.items.find((i) => i.id === id);
    if (!item) {
      throw new Error('already sent or removed');
    }
    return item;
  }
}
