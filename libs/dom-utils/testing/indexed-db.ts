import 'fake-indexeddb/auto';

import { IndexedDb } from '../src/indexed-db/indexed-db';
import { IndexedDbMigrationStep } from '../src/indexed-db/migration';

/** A database name no other test uses, in any test file: their workers share the `BroadcastChannel`s */
export const uniqueName = (prefix = 'test') => `${prefix}-${crypto.randomUUID()}`;

/** Lets queued tasks run, e.g. `BroadcastChannel` deliveries */
export const flush = (ms = 20) => new Promise<void>(resolve => setTimeout(resolve, ms));

export interface Todo {
  id?: number;
  title: string;
  done: number;
}

export interface Chunk {
  contentId: string;
  index: number;
  lastAccess: number;
  data: string;
}

export interface TestDb {
  todos: { key: number; value: Todo; indexes: { byDone: number } };
  chunks: { key: [string, number]; value: Chunk; indexes: { byLastAccess: number } };
  settings: { key: string; value: unknown };
}

export const TEST_MIGRATIONS: [IndexedDbMigrationStep, ...IndexedDbMigrationStep[]] = [
  m => m.createStore('todos', { keyPath: 'id', autoIncrement: true }).createIndex('byDone', 'done'),
  m => m.createStore('chunks', { keyPath: ['contentId', 'index'] }).createIndex('byLastAccess', 'lastAccess'),
  m => m.createStore('settings'),
];

/** A database with the test stores, under a name of its own */
export const testDb = (name = uniqueName()) => new IndexedDb<TestDb>(name, { migrations: TEST_MIGRATIONS });

/** Collects an async iterable into an array */
export const collect = async <T>(iterable: AsyncIterable<T>): Promise<T[]> => {
  const items: T[] = [];

  for await (const item of iterable) items.push(item);

  return items;
};
