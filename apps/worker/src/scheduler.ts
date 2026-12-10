/** Interval jobs. Jobs marked slowable stretch their interval by the credit slowdown factor. */
import type { Ctx } from './ctx.js';

export interface Job {
  name: string;
  everyMs: number;
  slowable: boolean;
  run: () => Promise<unknown>;
  lastRunAt: number | null;
  lastOkAt: number | null;
  lastError: string | null;
  running: boolean;
}

export class Scheduler {
  jobs: Job[] = [];
  private timer: NodeJS.Timeout | null = null;
  constructor(private readonly ctx: Ctx) {}

  add(
    name: string,
    everyMs: number,
    run: () => Promise<unknown>,
    opts: { slowable?: boolean; runAtStart?: boolean } = {},
  ): void {
    this.jobs.push({
      name,
      everyMs,
      slowable: opts.slowable ?? true,
      run,
      lastRunAt: opts.runAtStart === false ? this.ctx.now() : null,
      lastOkAt: null,
      lastError: null,
      running: false,
    });
  }

  start(tickMs = 1000): void {
    this.timer = setInterval(() => this.tick(), tickMs);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
  }

  tick(): void {
    const now = this.ctx.now();
    for (const j of this.jobs) {
      if (j.running) continue;
      const every = j.everyMs * (j.slowable ? this.ctx.slowdown.factor : 1);
      if (j.lastRunAt != null && now - j.lastRunAt < every) continue;
      j.running = true;
      j.lastRunAt = now;
      j.run()
        .then(() => {
          j.lastOkAt = this.ctx.now();
          j.lastError = null;
        })
        .catch((e: Error) => {
          j.lastError = e.message;
          this.ctx.log.warn({ job: j.name, err: e.message }, 'job failed');
        })
        .finally(() => {
          j.running = false;
        });
    }
  }
}
