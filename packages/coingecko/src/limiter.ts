/** A sliding-window limiter: at most `perMinute` starts in any 60 s window, FIFO. */
export class RateLimiter {
  private starts: number[] = [];
  private queue: (() => void)[] = [];
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private perMinute: number,
    private readonly maxQueue = 2000,
    private readonly now = () => Date.now(),
  ) {}

  get pending(): number {
    return this.queue.length;
  }

  setRate(perMinute: number): void {
    this.perMinute = perMinute;
  }

  acquire(): Promise<void> {
    if (this.queue.length >= this.maxQueue) return Promise.reject(new Error('rate limiter queue full'));
    return new Promise((resolve) => {
      this.queue.push(resolve);
      this.pump();
    });
  }

  private pump(): void {
    if (this.timer) return;
    const t = this.now();
    this.starts = this.starts.filter((s) => s > t - 60_000);
    while (this.queue.length && this.starts.length < this.perMinute) {
      this.starts.push(t);
      this.queue.shift()!();
    }
    if (this.queue.length) {
      const wait = Math.max(5, this.starts[0]! + 60_000 - t);
      this.timer = setTimeout(() => {
        this.timer = null;
        this.pump();
      }, wait);
      this.timer.unref?.();
    }
  }
}
