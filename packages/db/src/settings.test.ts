import { afterAll, describe, expect, it } from 'vitest';
import { connectPglite } from './client.js';
import { DEFAULT_SETTINGS, parseSettings, readSettings, readSettingsLog, writeSetting } from './settings.js';

describe('settings', () => {
  const conn = connectPglite();
  afterAll(async () => (await conn).close());

  it('defaults to everything on', async () => {
    const { db } = await conn;
    expect(await readSettings(db)).toEqual(DEFAULT_SETTINGS);
  });

  it('writes one key, keeps the others and logs the change', async () => {
    const { db } = await conn;
    await writeSetting(db, 'streetRateVisible', false, 1000);
    expect(await readSettings(db)).toEqual({ streetRateVisible: false, streetRateCollect: true });
    await writeSetting(db, 'streetRateCollect', false, 2000);
    const log = await readSettingsLog(db);
    expect(log.map((l) => l.at)).toEqual([2000, 1000]);
  });

  it('ignores junk values', () => {
    expect(parseSettings({ streetRateVisible: 'no', other: 1 })).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
  });
});
