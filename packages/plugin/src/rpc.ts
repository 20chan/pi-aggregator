import { type ChildProcess, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';

export type RpcRecord = Record<string, unknown> & { type: string };

/** A `pi --mode rpc` child process with id-correlated commands (docs/rpc.md). */
export class RpcProcess {
  readonly proc: ChildProcess;
  readonly exited: Promise<number | null>;
  onRecord: (record: RpcRecord) => void = () => {};
  private buffer = '';
  private stderrTail = '';
  private pending = new Map<
    string,
    { resolve: (r: RpcRecord) => void; reject: (e: Error) => void }
  >();

  constructor(
    command: string,
    args: string[],
    options: { cwd: string; env: NodeJS.ProcessEnv },
  ) {
    this.proc = spawn(command, ['--mode', 'rpc', ...args], {
      cwd: options.cwd,
      env: options.env,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    // Split on LF only: readline would also split on U+2028/2029 inside JSON strings.
    this.proc.stdout?.on('data', (chunk: Buffer) => {
      this.buffer += chunk.toString('utf8');
      let index = this.buffer.indexOf('\n');
      while (index >= 0) {
        const line = this.buffer.slice(0, index).replace(/\r$/, '');
        this.buffer = this.buffer.slice(index + 1);
        if (line) {
          this.dispatch(line);
        }
        index = this.buffer.indexOf('\n');
      }
    });
    this.proc.stderr?.on('data', (chunk: Buffer) => {
      this.stderrTail = (this.stderrTail + chunk.toString('utf8')).slice(-4000);
    });
    this.exited = new Promise((resolve) => {
      this.proc.on('exit', (code) => {
        for (const { reject } of this.pending.values()) {
          reject(
            new Error(
              `pi exited (${code}): ${this.stderrTail.trim().slice(-500)}`,
            ),
          );
        }
        this.pending.clear();
        resolve(code);
      });
      this.proc.on('error', (e) => {
        this.stderrTail += String(e);
        resolve(null);
      });
    });
  }

  get alive() {
    return this.proc.exitCode === null && this.proc.signalCode === null;
  }

  write(record: Record<string, unknown>) {
    this.proc.stdin?.write(`${JSON.stringify(record)}\n`);
  }

  /** Resolves with `data` of a successful response; rejects on `success: false` or exit. */
  request<T = unknown>(command: Record<string, unknown>, timeoutMs = 30_000) {
    const id = randomUUID();
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`pi did not answer ${command.type}`));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (r) => {
          clearTimeout(timer);
          r.success
            ? resolve(r.data as T)
            : reject(new Error(String(r.error ?? 'pi error')));
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        },
      });
      this.write({ ...command, id });
    });
  }

  /** Orderly shutdown (close stdin), then SIGTERM if pi doesn't exit. */
  async stop(graceMs = 5000) {
    this.proc.stdin?.end();
    const timer = setTimeout(() => this.proc.kill('SIGTERM'), graceMs);
    await this.exited;
    clearTimeout(timer);
  }

  private dispatch(line: string) {
    let record: RpcRecord;
    try {
      record = JSON.parse(line);
    } catch {
      return;
    }
    if (record.type === 'response' && typeof record.id === 'string') {
      const waiter = this.pending.get(record.id);
      if (waiter) {
        this.pending.delete(record.id);
        waiter.resolve(record);
        return;
      }
    }
    this.onRecord(record);
  }
}
