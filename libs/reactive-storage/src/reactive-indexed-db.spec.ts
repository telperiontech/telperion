/**
 * @jest-environment node
 */
import 'fake-indexeddb/auto';
import { firstValueFrom } from 'rxjs';
import { IndexedDb, IndexedDbClosedError, IndexedDbOutdatedError, IndexedDbUnavailableError, KeyRange } from '@telperion/dom-utils/indexed-db';

import { APP_MIGRATIONS, AppDb, appDb, flush, uniqueName, until } from '../testing/indexed-db';
import { ReactiveIndexedDb } from './reactive-indexed-db';

describe('ReactiveIndexedDb', () => {
  const instances: { destroy(): void }[] = [];
  const dbs: IndexedDb<any>[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
  const track = <T extends { destroy(): void }>(storage: T) => (instances.push(storage), storage);

  afterEach(() => {
    instances.splice(0).forEach((storage) => storage.destroy());
    dbs.splice(0).forEach((db) => db.close());
  });

  describe('its own database', () => {
    it('saves each store as a record of the object store "stores" in <appName>/reactive-storage', async () => {
      const appName = uniqueName();
      const storage = track(new ReactiveIndexedDb<'user'>(appName));

      await storage.set('user', 'profile.name', 'Ada');

      const db = new IndexedDb<{ stores: { key: string; value: unknown } }>(`${appName}/reactive-storage`, { migrations: [(m) => m.createStore('stores')] });
      dbs.push(db);

      expect(storage.db.name).toBe(`${appName}/reactive-storage`);
      expect(storage.objectStore).toBe('stores');
      expect(await db.store('stores').get('user')).toEqual({ profile: { name: 'Ada' } });
    });

    it('reads the stores already saved', async () => {
      const appName = uniqueName();
      const writer = track(new ReactiveIndexedDb<'a' | 'b'>(appName));

      await writer.set('a', '', 1);
      await writer.set('b', 'x', 2);

      const reader = track(new ReactiveIndexedDb<'a' | 'b'>(appName));

      expect(await firstValueFrom(reader.get('a'))).toBe(1);
      expect(await firstValueFrom(reader.get('b', 'x'))).toBe(2);
    });

    it('keeps two instances on one database in step, through BroadcastChannel', async () => {
      const appName = uniqueName();
      const first = track(new ReactiveIndexedDb<'settings'>(appName));
      const second = track(new ReactiveIndexedDb<'settings'>(appName));

      expect(await firstValueFrom(second.get<unknown>('settings', 'theme'))).toBeUndefined();

      await first.set('settings', 'theme', 'dark');
      expect(await until(second.get<unknown>('settings', 'theme'), (theme) => theme === 'dark')).toBe('dark');

      await second.patch('settings', '', { lang: 'tr' });
      expect(await until(first.get('settings'), (settings) => settings?.['lang'] === 'tr')).toEqual({ theme: 'dark', lang: 'tr' });

      await first.delete('settings');
      expect(await until(second.get<unknown>('settings'), (settings) => settings === undefined)).toBeUndefined();
    });

    it('closes its database on destroy: changes stop and writes reject', async () => {
      const appName = uniqueName();
      const storage = new ReactiveIndexedDb<'a'>(appName);

      await storage.set('a', '', 1);
      storage.destroy();

      await expect(storage.db.store('stores').get('a')).rejects.toBeInstanceOf(IndexedDbClosedError);
    });
  });

  describe("the app's database", () => {
    it('uses an object store next to the app’s others', async () => {
      const db = appDb(uniqueName());
      dbs.push(db);

      const storage = track(new ReactiveIndexedDb<'theme'>(db, 'settings'));

      await db.store('files').put({ name: 'a.mp4', size: 3 }, 'a');
      await storage.set('theme', '', 'dark');

      expect(await db.store('settings').get('theme')).toBe('dark');
      expect(await db.store('files').get('a')).toEqual({ name: 'a.mp4', size: 3 });
      expect(await firstValueFrom(storage.get<unknown>('theme'))).toBe('dark');
    });

    it('observes direct writes to its object store made through another instance of the database, and only those', async () => {
      const name = uniqueName();
      const db = appDb(name);
      const other = appDb(name);
      dbs.push(db, other);

      const storage = track(new ReactiveIndexedDb<'theme' | 'a'>(db, 'settings'));

      expect(await firstValueFrom(storage.get<unknown>('theme'))).toBeUndefined();

      await other.store('files').put({ name: 'theme', size: 1 }, 'theme');
      await other.store('settings').put('light', 'theme');

      expect(await until(storage.get<unknown>('theme'), (theme) => theme === 'light')).toBe('light');
    });

    it('re-reads every known store after a range delete or a clear, which name no keys', async () => {
      const name = uniqueName();
      const db = appDb(name);
      const other = appDb(name);
      dbs.push(db, other);

      // Saved before the instance started: known from the snapshot
      await other.store('settings').put(1, 'a');

      const storage = track(new ReactiveIndexedDb<'a' | 'b' | 'c'>(db, 'settings'));

      expect(await firstValueFrom(storage.get<unknown>('a'))).toBe(1);
      // Saved after: known from the change
      await other.store('settings').put(2, 'b');
      await other.store('settings').put(3, 'c');
      await until(storage.get<unknown>('c'), (value) => value === 3);

      await other.store('settings').delete(KeyRange.fromBounds({ lower: 'a', upper: 'b', lowerOpen: false, upperOpen: false })!);
      expect(await until(storage.get<unknown>('a'), (value) => value === undefined)).toBeUndefined();
      expect(await until(storage.get<unknown>('b'), (value) => value === undefined)).toBeUndefined();
      expect(await firstValueFrom(storage.get<unknown>('c'))).toBe(3);

      await other.store('settings').clear();
      expect(await until(storage.get<unknown>('c'), (value) => value === undefined)).toBeUndefined();
    });

    it('leaves the database open on destroy, and stops listening', async () => {
      const name = uniqueName();
      const db = appDb(name);
      const other = appDb(name);
      dbs.push(db, other);

      const storage = new ReactiveIndexedDb<'theme'>(db, 'settings');
      const seen: unknown[] = [];

      storage.get<unknown>('theme').subscribe((theme) => seen.push(theme));
      await flush();
      storage.destroy();

      await other.store('settings').put('dark', 'theme');
      await flush();

      expect(seen).toEqual([undefined]);
      expect(await db.store('settings').get('theme')).toBe('dark');
    });

    it('locks per database and object store', () => {
      const db = appDb('lock-name');
      dbs.push(db);

      const storage = track(new ReactiveIndexedDb(db, 'settings'));

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect((storage as any)[ReactiveIndexedDb.Props.LOCK]).toBe('indexeddb/lock-name/settings');
    });
  });

  describe('when the database is outdated', () => {
    it('keeps the last values: no more changes, writes reject', async () => {
      const name = uniqueName();
      const db = appDb(name);
      const storage = track(new ReactiveIndexedDb<'theme'>(db, 'settings'));
      const seen: unknown[] = [];

      storage.get<unknown>('theme').subscribe((theme) => seen.push(theme));
      await storage.set('theme', '', 'dark');
      await until(storage.get<unknown>('theme'), (theme) => theme === 'dark');

      const newer = new IndexedDb<AppDb>(name, { migrations: [...APP_MIGRATIONS, (m) => m.createStore('extra')] });
      dbs.push(newer);

      await newer.store('settings').put('light', 'theme');
      await db.outdated;
      await flush();

      expect(seen).toEqual([undefined, 'dark']);
      await expect(storage.set('theme', '', 'blue')).rejects.toBeInstanceOf(IndexedDbOutdatedError);
      expect(await firstValueFrom(storage.get<unknown>('theme'))).toBe('dark');
    });
  });

  describe('when IndexedDB is unavailable', () => {
    it('is empty, and writes reject', async () => {
      const factory = { open: () => { throw new DOMException('blocked', 'SecurityError'); } } as unknown as IDBFactory;
      const db = new IndexedDb(uniqueName(), { migrations: APP_MIGRATIONS, factory });
      const storage = track(new ReactiveIndexedDb<'theme'>(db, 'settings'));

      expect(await firstValueFrom(storage.get<unknown>('theme'))).toBeUndefined();
      await expect(storage.set('theme', '', 'dark')).rejects.toBeInstanceOf(IndexedDbUnavailableError);
      expect(await firstValueFrom(storage.get<unknown>('theme'))).toBeUndefined();
    });
  });
});
