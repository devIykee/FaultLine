/** G4 ingest (B8 step 1), name enrichment and backfill after a reconnect. */
import type { G4Message } from '@faultline/coingecko';
import { normalizeName, type ThemeIndex } from '@faultline/core';
import { t } from '@faultline/db';
import { and, desc, eq, isNull, lt, sql } from 'drizzle-orm';
import type { Ctx } from './ctx.js';

export const BIN_MS = 10_000;
export const binStart = (ms: number) => new Date(Math.floor(ms / BIN_MS) * BIN_MS);

export async function bumpBin(ctx: Ctx, at: number, kind: G4Message['ty']): Promise<void> {
  const col = kind === 'launchpad_new' ? 'launchpad_new' : kind === 'dex_new' ? 'dex_new' : 'graduated';
  const total = kind === 'launchpad_graduated' ? 0 : 1;
  await ctx.db.execute(sql`
    insert into launch_bins (bin_start, total, launchpad_new, dex_new, graduated)
    values (${binStart(at)}, ${total}, ${col === 'launchpad_new' ? 1 : 0}, ${col === 'dex_new' ? 1 : 0}, ${col === 'graduated' ? 1 : 0})
    on conflict (bin_start) do update set
      total = launch_bins.total + excluded.total,
      launchpad_new = launch_bins.launchpad_new + excluded.launchpad_new,
      dex_new = launch_bins.dex_new + excluded.dex_new,
      graduated = launch_bins.graduated + excluded.graduated`);
}

/** Saves a theme's current state so the index can be rebuilt after a restart. */
export async function saveTheme(ctx: Ctx, themes: ThemeIndex, id: string): Promise<void> {
  const th = themes.get(id);
  if (!th) return;
  const rep = th.reps[0]!;
  const row = {
    id,
    label: themes.label(id),
    keyWords: rep.words,
    joinedKey: rep.joined,
    firstSeenAt: new Date(th.firstSeenAt),
    lastSeenAt: new Date(th.lastSeenAt),
    memberCount: th.memberCount,
    representatives: { reps: th.reps, labels: Object.fromEntries(th.labelCounts) },
  };
  await ctx.db.insert(t.themes).values(row).onConflictDoUpdate({ target: t.themes.id, set: row });
}

export async function assignTheme(
  ctx: Ctx,
  themes: ThemeIndex,
  tokenAddress: string,
  name: string | null,
  symbol: string | null,
  at: number,
): Promise<string | null> {
  const r = themes.assign(name, symbol, at);
  if (!r) return null;
  await ctx.db.update(t.launches).set({ themeId: r.id }).where(eq(t.launches.tokenAddress, tokenAddress));
  await saveTheme(ctx, themes, r.id);
  return r.id;
}

export async function handleG4(
  ctx: Ctx,
  themes: ThemeIndex,
  m: G4Message,
  source: 'ws' | 'rest',
): Promise<'new' | 'dup' | 'graduated' | 'skip'> {
  if (m.n !== 'solana') return 'skip';
  const at = m.t * 1000;
  const now = ctx.now();
  if (m.ty === 'launchpad_graduated') {
    const res = await ctx.db
      .update(t.launches)
      .set({ graduatedAt: new Date(at), graduatedPool: m.pa ?? null })
      .where(and(eq(t.launches.tokenAddress, m.ta), isNull(t.launches.graduatedAt)))
      .returning({ a: t.launches.tokenAddress });
    await bumpBin(ctx, at, m.ty);
    if (res.length && m.pa) {
      // Keep the bonding-curve market and add the new pool for any burst the token belongs to.
      await ctx.db.execute(
        sql`update burst_markets set is_bonding_curve = true where token_address = ${m.ta} and pool_address = ${m.fpa ?? ''}`,
      );
      await ctx.db.execute(sql`
        insert into burst_markets (burst_id, token_address, pool_address, dex, role, is_bonding_curve, symbol, name, price_at_detection, added_at)
        select burst_id, token_address, ${m.pa}, null, role, false, symbol, name, null, ${new Date(now)}
        from burst_markets where token_address = ${m.ta} and pool_address = ${m.fpa ?? ''}
        on conflict do nothing`);
    }
    return 'graduated';
  }
  const inserted = await ctx.db
    .insert(t.launches)
    .values({
      tokenAddress: m.ta,
      eventType: m.ty,
      name: m.tn ?? null,
      symbol: m.tsy ?? null,
      poolAddress: m.pa ?? null,
      createdAt: new Date(at),
      receivedAt: new Date(now),
      source,
      namesFetchedAt: m.tn || m.tsy ? new Date(now) : null,
    })
    .onConflictDoNothing()
    .returning({ a: t.launches.tokenAddress });
  if (!inserted.length) return 'dup';
  await bumpBin(ctx, at, m.ty);
  if (m.tn || m.tsy) await assignTheme(ctx, themes, m.ta, m.tn ?? null, m.tsy ?? null, at);
  return 'new';
}

/** Every 10 s: names for tokens that arrived without one, 50 per call. */
export async function enrichNames(ctx: Ctx, themes: ThemeIndex): Promise<number> {
  const cutoff = new Date(ctx.now() - 5_000);
  const rows = await ctx.db
    .select({ a: t.launches.tokenAddress, createdAt: t.launches.createdAt })
    .from(t.launches)
    .where(and(isNull(t.launches.namesFetchedAt), lt(t.launches.receivedAt, cutoff)))
    .orderBy(t.launches.receivedAt)
    .limit(200);
  let named = 0;
  for (let i = 0; i < rows.length; i += 50) {
    const batch = rows.slice(i, i + 50);
    const tokens = await ctx.cg.tokensMulti(batch.map((r) => r.a));
    const byAddr = new Map(tokens.map((x) => [x.address, x]));
    for (const r of batch) {
      const tok = byAddr.get(r.a);
      // CoinGecko may not have indexed a brand-new token yet: try again later, for up to 15 minutes.
      if (!tok && ctx.now() - r.createdAt.getTime() < 15 * 60_000) continue;
      await ctx.db
        .update(t.launches)
        .set({ name: tok?.name ?? null, symbol: tok?.symbol ?? null, namesFetchedAt: new Date(ctx.now()) })
        .where(eq(t.launches.tokenAddress, r.a));
      if (tok && (tok.name || tok.symbol) && normalizeName(tok.name, tok.symbol).joined) {
        await assignTheme(ctx, themes, r.a, tok.name, tok.symbol, r.createdAt.getTime());
        named++;
      }
    }
  }
  return named;
}

/** After a reconnect: page the REST new-pools list until it overlaps the last token we saw. */
export async function backfill(
  ctx: Ctx,
  themes: ThemeIndex,
  maxPages = 10,
  sinceMs: number | null = null,
): Promise<number> {
  let added = 0;
  if (sinceMs == null) {
    const [last] = await ctx.db
      .select({ c: t.launches.createdAt })
      .from(t.launches)
      .orderBy(desc(t.launches.createdAt))
      .limit(1);
    sinceMs = last?.c.getTime() ?? null;
  }
  // No history (first start): one page is enough to begin with.
  if (sinceMs == null) maxPages = 1;
  for (let page = 1; page <= maxPages; page++) {
    const r = await ctx.cg.newPools(page);
    let overlap = false;
    for (const p of r.data) {
      const tokenId = p.relationships?.base_token?.data?.id?.replace(/^solana_/, '');
      if (!tokenId) continue;
      const created = p.attributes.pool_created_at ? Date.parse(p.attributes.pool_created_at) : ctx.now();
      const inc = (r.included ?? []).find((x) => x.type === 'token' && x.attributes.address === tokenId);
      const res = await handleG4(
        ctx,
        themes,
        {
          ty: p.relationships?.dex?.data?.id === 'pump-fun' ? 'launchpad_new' : 'dex_new',
          n: 'solana',
          ta: tokenId,
          tn: (inc?.attributes.name as string) ?? null,
          tsy: (inc?.attributes.symbol as string) ?? null,
          pa: p.attributes.address,
          fpa: null,
          t: Math.floor(created / 1000),
        },
        'rest',
      );
      if (sinceMs != null && created <= sinceMs) overlap = true;
      if (res === 'new') added++;
    }
    if (overlap || r.data.length < 20) break;
  }
  return added;
}

export async function restoreThemes(ctx: Ctx, themes: ThemeIndex): Promise<number> {
  const since = new Date(ctx.now() - 24 * 3600_000);
  const rows = await ctx.db.select().from(t.themes).where(sql`${t.themes.lastSeenAt} >= ${since}`);
  for (const r of rows) {
    const rep = r.representatives as {
      reps: { words: string[]; joined: string; cjk: boolean }[];
      labels: Record<string, number>;
    };
    themes.load({
      id: r.id,
      reps: rep.reps,
      labelCounts: new Map(Object.entries(rep.labels ?? {})),
      firstSeenAt: r.firstSeenAt.getTime(),
      lastSeenAt: r.lastSeenAt.getTime(),
      memberCount: r.memberCount,
    });
  }
  return rows.length;
}
