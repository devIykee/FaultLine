import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BusyError, impactPct, Jupiter, orderResponse, routeLabel } from './jupiter.js';

const fx = (n: string) =>
  JSON.parse(readFileSync(new URL(`../../../fixtures/recorded/${n}.json`, import.meta.url), 'utf8'));

describe('jupiter', () => {
  it('parses recorded /order quotes', () => {
    const q = orderResponse.parse(fx('jup_order_quote'));
    expect(q.requestId).toBeTruthy();
    expect(impactPct(q)).toBeCloseTo(0.0224, 3);
    const b = orderResponse.parse(fx('jup_order_bonding'));
    expect(routeLabel(b)).toBe('Pump.fun');
  });
  it('answers busy when the queue is full', async () => {
    let calls = 0;
    const j = new Jupiter({
      gapMs: 10_000,
      fetchImpl: (async () => {
        calls++;
        return new Response(JSON.stringify(fx('jup_order_quote')));
      }) as typeof fetch,
    });
    const reqs = Array.from({ length: 10 }, () =>
      j.order({ inputMint: 'a', outputMint: 'b', amount: '1' }).catch((e) => e),
    );
    const first = await reqs[0];
    expect(first.requestId).toBeTruthy();
    const last = await reqs[9];
    expect(last).toBeInstanceOf(BusyError);
    expect(calls).toBe(1);
  }, 1000);
});
