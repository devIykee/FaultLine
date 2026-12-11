import { sql } from 'drizzle-orm';
import { getDb } from '@/server/db';
import { feedAfter, lastFeedId } from '@/server/queries';
import { ms, num, rows } from '@/server/sql';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Server-Sent Events (B11): feed events after Last-Event-ID, a bin every 10 s, a comment heartbeat every 15 s. */
export async function GET(req: Request) {
  const db = await getDb();
  const header = req.headers.get('last-event-id');
  let cursor = header && /^\d+$/.test(header) ? Number(header) : await lastFeedId(db);
  const enc = new TextEncoder();
  let closed = false;
  const timers: ReturnType<typeof setInterval>[] = [];
  const stream = new ReadableStream({
    start(ctrl) {
      const send = (s: string) => {
        if (!closed) ctrl.enqueue(enc.encode(s));
      };
      send('retry: 5000\n\n');
      timers.push(
        setInterval(async () => {
          try {
            for (const e of await feedAfter(db, cursor)) {
              cursor = e.id;
              send(`id: ${e.id}\nevent: feed\ndata: ${JSON.stringify(e)}\n\n`);
            }
          } catch {}
        }, 2000),
      );
      let lastBin = 0;
      timers.push(
        setInterval(async () => {
          try {
            const r = await rows(
              db,
              sql`select bin_start, total from launch_bins order by bin_start desc limit 2`,
            );
            for (const x of r.reverse()) {
              const b = ms(x.bin_start);
              if (b < lastBin) continue;
              lastBin = b;
              send(`event: bin\ndata: ${JSON.stringify({ binStart: b, total: num(x.total) })}\n\n`);
            }
          } catch {}
        }, 10_000),
      );
      timers.push(setInterval(() => send(': heartbeat\n\n'), 15_000));
    },
    cancel() {
      closed = true;
      for (const t of timers) clearInterval(t);
    },
  });
  req.signal.addEventListener('abort', () => {
    closed = true;
    for (const t of timers) clearInterval(t);
  });
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
      Connection: 'keep-alive',
    },
  });
}
