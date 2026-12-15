/**
 * @jest-environment node
 */
import 'fake-indexeddb/auto';
import { firstValueFrom } from 'rxjs';
import { IndexedDb, IndexedDbOutdatedError } from '@telperion/dom-utils/indexed-db';

import { APP_MIGRATIONS, AppDb, appDb, flush, uniqueName, until } from '../testing/indexed-db';
import { ReactiveIndexedDb } from './reactive-indexed-db';

// One rejected write per file: a write queued after a rejected one (any instance) makes
// `FifoPromise` of @telperion/ts-utils leave an unhandled rejection behind.
describe('ReactiveIndexedDb when the database is outdated', () => {
  it('keeps the last values once the database is outdated: no more changes, writes reject', async () => {
    const name = uniqueName();
    const db = appDb(name);
    const storage = new ReactiveIndexedDb<'theme'>(db, 'settings');
    const seen: unknown[] = [];

    storage.get<unknown>('theme').subscribe((theme) => seen.push(theme));
    await storage.set('theme', '', 'dark');
    await until(storage.get<unknown>('theme'), (theme) => theme === 'dark');

    const newer = new IndexedDb<AppDb>(name, { migrations: [...APP_MIGRATIONS, (m) => m.createStore('extra')] });

    await newer.store('settings').put('light', 'theme');
    await db.outdated;
    await flush();

    expect(seen).toEqual([undefined, 'dark']);
    await expect(storage.set('theme', '', 'blue')).rejects.toBeInstanceOf(IndexedDbOutdatedError);
    expect(await firstValueFrom(storage.get<unknown>('theme'))).toBe('dark');

    storage.destroy();
    newer.close();
  });
});
