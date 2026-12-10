/** Server-side Jupiter Swap API V2 client. Holds the API key; never import this in browser code. */
import { z } from 'zod';

export const JUP_BASE = 'https://api.jup.ag/swap/v2';

export const orderResponse = z
  .object({
    transaction: z.string().nullable().optional(),
    requestId: z.string(),
    inAmount: z.string(),
    outAmount: z.string(),
    otherAmountThreshold: z.string().optional(),
    router: z.string().optional(),
    mode: z.string().optional(),
    feeBps: z.number().optional(),
    feeMint: z.string().optional(),
    priceImpactPct: z.union([z.string(), z.number()]).optional(),
    priceImpact: z.number().optional(),
    slippageBps: z.number().optional(),
    routePlan: z
      .array(
        z
          .object({
            percent: z.number().optional(),
            swapInfo: z.object({ label: z.string().optional() }).passthrough(),
          })
          .passthrough(),
      )
      .optional(),
    errorCode: z.number().optional(),
    errorMessage: z.string().optional(),
    transactionVersion: z.union([z.number(), z.string()]).optional(),
    gasless: z.boolean().optional(),
  })
  .passthrough();
export type OrderResponse = z.infer<typeof orderResponse>;

export const executeResponse = z
  .object({
    status: z.enum(['Success', 'Failed']),
    signature: z.string().optional().nullable(),
    code: z.number().optional(),
    slot: z.union([z.string(), z.number()]).optional().nullable(),
    error: z.string().optional().nullable(),
    totalInputAmount: z.string().optional(),
    totalOutputAmount: z.string().optional(),
    inputAmountResult: z.string().optional(),
    outputAmountResult: z.string().optional(),
  })
  .passthrough();
export type ExecuteResponse = z.infer<typeof executeResponse>;

const ix = z.object({
  programId: z.string(),
  accounts: z.array(z.object({ pubkey: z.string(), isSigner: z.boolean(), isWritable: z.boolean() })),
  data: z.string(),
});
export const buildResponse = z
  .object({
    inAmount: z.string().optional(),
    outAmount: z.string().optional(),
    priceImpactPct: z.union([z.string(), z.number()]).optional(),
    computeBudgetInstructions: z.array(ix).default([]),
    setupInstructions: z.array(ix).default([]),
    swapInstruction: ix,
    cleanupInstruction: ix.nullable().optional(),
    otherInstructions: z.array(ix).default([]),
    addressesByLookupTableAddress: z.record(z.string(), z.array(z.string())).nullable().optional(),
    blockhashWithMetadata: z.object({
      blockhash: z.union([z.string(), z.array(z.number())]),
      lastValidBlockHeight: z.union([z.number(), z.string()]),
    }),
  })
  .passthrough();
export type BuildResponse = z.infer<typeof buildResponse>;
export type JupIx = z.infer<typeof ix>;

export class BusyError extends Error {
  constructor() {
    super('Busy, try again in a moment');
  }
}

/** One request a second for the free key, with a short queue; past that we answer "busy". */
class Pacer {
  private next = 0;
  private waiting = 0;
  constructor(
    private readonly gapMs: number,
    private readonly maxWaiting: number,
  ) {}
  async take(): Promise<void> {
    if (this.waiting >= this.maxWaiting) throw new BusyError();
    const now = Date.now();
    const at = Math.max(now, this.next);
    this.next = at + this.gapMs;
    if (at > now) {
      this.waiting++;
      await new Promise((r) => setTimeout(r, at - now));
      this.waiting--;
    }
  }
}

export interface JupiterOptions {
  apiKey?: string;
  base?: string;
  gapMs?: number;
  fetchImpl?: typeof fetch;
}

export class Jupiter {
  private readonly pacer: Pacer;
  private readonly f: typeof fetch;
  constructor(private readonly o: JupiterOptions = {}) {
    this.pacer = new Pacer(o.gapMs ?? (o.apiKey ? 1000 : 2000), 8);
    this.f = o.fetchImpl ?? fetch;
  }

  private headers(): Record<string, string> {
    const h: Record<string, string> = { accept: 'application/json' };
    if (this.o.apiKey) h['x-api-key'] = this.o.apiKey;
    return h;
  }

  private async getJson(path: string, q: Record<string, string | number | undefined>) {
    await this.pacer.take();
    const u = new URL((this.o.base ?? JUP_BASE) + path);
    for (const [k, v] of Object.entries(q)) if (v !== undefined) u.searchParams.set(k, String(v));
    const res = await this.f(u, { headers: this.headers(), signal: AbortSignal.timeout(15_000) });
    if (res.status === 429) throw new BusyError();
    const body = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, body };
  }

  async order(p: {
    inputMint: string;
    outputMint: string;
    amount: string;
    taker?: string;
  }): Promise<OrderResponse | { error: string; status: number }> {
    const r = await this.getJson('/order', { ...p });
    if (!r.ok) return { error: String((r.body as { error?: string }).error ?? 'No route'), status: r.status };
    return orderResponse.parse(r.body);
  }

  async execute(p: { signedTransaction: string; requestId: string }): Promise<ExecuteResponse> {
    // /execute has its own rate-limit bucket, so it skips the pacer.
    const res = await this.f(`${this.o.base ?? JUP_BASE}/execute`, {
      method: 'POST',
      headers: { ...this.headers(), 'content-type': 'application/json' },
      body: JSON.stringify(p),
      signal: AbortSignal.timeout(60_000),
    });
    if (res.status === 429) throw new BusyError();
    return executeResponse.parse(await res.json());
  }

  async build(p: {
    inputMint: string;
    outputMint: string;
    amount: string;
    taker: string;
    slippageBps?: number | 'rtse';
  }) {
    const r = await this.getJson('/build', {
      ...p,
      slippageBps: p.slippageBps ?? 'rtse',
      transactionVersion: '0',
    });
    if (!r.ok)
      return { error: String((r.body as { error?: string }).error ?? 'No route'), status: r.status } as const;
    return buildResponse.parse(r.body);
  }
}

export function routeLabel(o: OrderResponse): string {
  const labels = [...new Set((o.routePlan ?? []).map((r) => r.swapInfo.label).filter(Boolean))];
  return labels.length ? labels.join(', ') : (o.router ?? 'Jupiter');
}

export function impactPct(o: { priceImpactPct?: string | number; priceImpact?: number }): number | null {
  if (o.priceImpactPct != null) {
    const v = Number(o.priceImpactPct);
    if (Number.isFinite(v)) return Math.abs(v) * 100;
  }
  return o.priceImpact != null ? Math.abs(o.priceImpact) : null;
}
