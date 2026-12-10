import { describe, expect, it } from 'vitest';
import { baselineShare, detectBursts, lgamma } from './kleinberg.js';
import { magnitude } from './magnitude.js';

const RATE = 28; // launches a minute overall
const BINS = 360; // six hours of 1-minute bins

function stream(themeAt: Record<number, number>) {
  const d = Array.from({ length: BINS }, () => RATE);
  const r = Array.from({ length: BINS }, (_, i) => themeAt[i] ?? 0);
  for (let i = 0; i < BINS; i++) d[i]! += 0; // theme launches are part of the 28
  return { d, r };
}
const p0New = baselineShare(0, RATE * 1440);

describe('lgamma', () => {
  it('matches factorials', () => {
    expect(Math.exp(lgamma(6))).toBeCloseTo(120, 6);
  });
});

describe('Kleinberg two-state model', () => {
  it('ignores one stray launch', () => {
    const { d, r } = stream({ 200: 1 });
    expect(detectBursts(d, r, p0New).burst).toBeNull();
  });
  it('ignores 3 launches over 3 minutes', () => {
    const { d, r } = stream({ 357: 1, 358: 1, 359: 1 });
    expect(detectBursts(d, r, p0New).inBurstNow).toBe(false);
  });
  it('flags 6 launches in 2 minutes', () => {
    const { d, r } = stream({ 358: 3, 359: 3 });
    const res = detectBursts(d, r, p0New);
    expect(res.inBurstNow).toBe(true);
    expect(res.burst).toEqual({ start: 358, end: 359 });
  });
  it('flags 37 launches in 9 minutes', () => {
    const at: Record<number, number> = {};
    const per = [4, 4, 4, 4, 5, 4, 4, 4, 4];
    per.forEach((n, i) => {
      at[351 + i] = n;
    });
    const res = detectBursts(...(Object.values(stream(at)) as [number[], number[]]), p0New);
    expect(res.inBurstNow).toBe(true);
    expect(res.burst!.end - res.burst!.start + 1).toBe(9);
  });
  it('finds a burst that has ended', () => {
    const { d, r } = stream({ 100: 5, 101: 5 });
    const res = detectBursts(d, r, p0New);
    expect(res.inBurstNow).toBe(false);
    expect(res.burst).toEqual({ start: 100, end: 101 });
  });
  it('stays quiet for a busy theme at its normal share', () => {
    const p0 = baselineShare(500, RATE * 1440);
    const at: Record<number, number> = {};
    for (let i = 0; i < BINS; i += 3) at[i] = 1; // ~0.33 a minute, about its usual share
    const { d, r } = stream(at);
    expect(detectBursts(d, r, p0).burst).toBeNull();
  });
});

describe('magnitude', () => {
  it('matches the guide values in the brief', () => {
    expect(magnitude(5, RATE * 2, p0New)).toBeCloseTo(4.3, 1);
    expect(magnitude(37, RATE * 9, p0New)).toBeCloseTo(5.3, 1);
    expect(magnitude(20, RATE * 10, baselineShare(500, RATE * 1440))).toBeCloseTo(2.1, 1);
  });
});
