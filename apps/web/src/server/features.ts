import 'server-only';
import { DEFAULT_SETTINGS, readSettings, type Settings } from '@faultline/db';
import { NextResponse } from 'next/server';
import { cache } from 'react';
import { getDb } from './db';

/** Admin settings for this request (one read per render). If the database is down, the defaults apply. */
export const getSettings = cache(async (): Promise<Settings> => {
  try {
    return await readSettings(await getDb());
  } catch {
    return DEFAULT_SETTINGS;
  }
});

export const streetRateVisible = async () => (await getSettings()).streetRateVisible;

/** For Street Rate API routes: a 404 while an admin has switched Street Rate off, else null. */
export async function streetRateGone(): Promise<NextResponse | null> {
  if (await streetRateVisible()) return null;
  return NextResponse.json({ error: 'Not found' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
}
