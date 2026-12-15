import { Observable, filter, firstValueFrom, timeout } from 'rxjs';
import { IndexedDb, IndexedDbMigrationStep } from '@telperion/dom-utils/indexed-db';

/** A name no other test uses: test files share the `BroadcastChannel`s of their process */
export const uniqueName = (prefix = 'test') => `${prefix}-${crypto.randomUUID()}`;

/** Lets queued tasks run, e.g. `BroadcastChannel` deliveries */
export const flush = (ms = 30) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The first value that matches, or a timeout error */
export const until = <T>(values: Observable<T>, matches: (value: T) => boolean) => firstValueFrom(values.pipe(filter(matches), timeout(2000)));

export interface AppDb {
  files: { key: string; value: { name: string; size: number } };
  settings: { key: string; value: unknown };
}

/** An app's database with a store of its own and one for reactive storage */
export const APP_MIGRATIONS: [IndexedDbMigrationStep, ...IndexedDbMigrationStep[]] = [
  (m) => m.createStore('files'),
  (m) => m.createStore('settings'),
];

export const appDb = (name: string) => new IndexedDb<AppDb>(name, { migrations: APP_MIGRATIONS });
