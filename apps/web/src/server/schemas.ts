import 'server-only';
import { z } from 'zod';
import { COINS } from '@/lib/currencies';

export const coinQuery = z.object({
  coin: z.enum(COINS.map((c) => c.id) as [string, ...string[]]).default('tether'),
});
