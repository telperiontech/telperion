/**
 * @jest-environment node
 */
import 'fake-indexeddb/auto';
import { firstValueFrom } from 'rxjs';
import { IndexedDb, IndexedDbUnavailableError } from '@telperion/dom-utils/indexed-db';

import { APP_MIGRATIONS, uniqueName } from '../testing/indexed-db';
import { ReactiveIndexedDb } from './reactive-indexed-db';

// One rejected write per file: a write queued after a rejected one (any instance) makes
// `FifoPromise` of @telperion/ts-utils leave an unhandled rejection behind.
describe('ReactiveIndexedDb when IndexedDB is unavailable', () => {
  it('is empty where IndexedDB is unavailable, and writes reject', async () => {
    const factory = { open: () => { throw new DOMException('blocked', 'SecurityError'); } } as unknown as IDBFactory;
    const db = new IndexedDb(uniqueName(), { migrations: APP_MIGRATIONS, factory });
    const storage = new ReactiveIndexedDb<'theme'>(db, 'settings');

    expect(await firstValueFrom(storage.get<unknown>('theme'))).toBeUndefined();
    await expect(storage.set('theme', '', 'dark')).rejects.toBeInstanceOf(IndexedDbUnavailableError);
    expect(await firstValueFrom(storage.get<unknown>('theme'))).toBeUndefined();

    storage.destroy();
  });
});
