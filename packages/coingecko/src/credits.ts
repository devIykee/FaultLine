/** Counts REST calls and WebSocket messages per UTC day. Persistence is the caller's job. */
import { WS_MESSAGE_CREDIT } from '@faultline/core';

export interface DayUsage {
  day: string;
  restCalls: number;
  wsMessages: number;
}

export class CreditMeter {
  usage: DayUsage;
  constructor(
    initial?: DayUsage,
    private readonly now = () => Date.now(),
  ) {
    this.usage =
      initial && initial.day === CreditMeter.dayOf(this.now())
        ? { ...initial }
        : CreditMeter.empty(this.now());
  }
  static dayOf(ms: number): string {
    return new Date(ms).toISOString().slice(0, 10);
  }
  static empty(ms: number): DayUsage {
    return { day: CreditMeter.dayOf(ms), restCalls: 0, wsMessages: 0 };
  }
  private roll(): void {
    const d = CreditMeter.dayOf(this.now());
    if (d !== this.usage.day) this.usage = { day: d, restCalls: 0, wsMessages: 0 };
  }
  rest(n = 1): void {
    this.roll();
    this.usage.restCalls += n;
  }
  ws(n = 1): void {
    this.roll();
    this.usage.wsMessages += n;
  }
  get credits(): number {
    this.roll();
    return this.usage.restCalls + this.usage.wsMessages * WS_MESSAGE_CREDIT;
  }
}
