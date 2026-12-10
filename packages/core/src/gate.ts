/** The alert gate (B8 step 7): what must hold before a burst is published. */
import { seismoConfig } from './config.js';

export interface GateInput {
  inBurstNow: boolean;
  tokens: number;
  distinctCreators: number;
  creatorsKnown: number;
  magnitude: number;
}

export interface GateResult {
  pass: boolean;
  reasons: string[];
  /** True when creator info was incomplete, so the UI says "at least k creators". */
  creatorsAtLeast: boolean;
}

export function applyGate(g: GateInput, cfg = seismoConfig.gate): GateResult {
  const reasons: string[] = [];
  if (!g.inBurstNow) reasons.push('not in burst state in the latest bin');
  if (g.tokens < cfg.minTokens) reasons.push(`only ${g.tokens} tokens`);
  if (g.distinctCreators < cfg.minCreators) reasons.push(`only ${g.distinctCreators} distinct creators`);
  if (g.tokens > 0 && g.distinctCreators / g.tokens < cfg.minCreatorRatio)
    reasons.push('too few creators for the number of tokens');
  if (g.magnitude < cfg.minMagnitude) reasons.push(`magnitude ${g.magnitude.toFixed(1)} below ${cfg.minMagnitude}`);
  return { pass: reasons.length === 0, reasons, creatorsAtLeast: g.creatorsKnown < g.tokens };
}
