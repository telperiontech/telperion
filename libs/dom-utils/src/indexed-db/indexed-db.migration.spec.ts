import { describe, expect, it, vi } from 'vitest';

import { TEST_MIGRATIONS, TestDb, flush, uniqueName } from '../../testing/indexed-db';
import { IndexedDbClosedError, IndexedDbMigrationError, IndexedDbOutdatedError, IndexedDbUnavailableError } from './errors';
import { IndexedDb } from './indexed-db';
import { IndexedDbMigrationStep } from './migration';

describe('IndexedDb migrations', () => {
  it('takes its version from the number of steps and runs every step on a new database', async () => {
    const db = new IndexedDb<TestDb>(uniqueName(), { migrations: TEST_MIGRATIONS });

    expect(db.version).toBe(3);
    await db.store('settings').put('dark', 'theme');
    expect(await db.store('settings').get('theme')).toBe('dark');
    expect(await db.store('todos').index('byDone').count()).toBe(0);
    db.close();
  });

  it('runs only the steps an older database has not run, and they can reshape its records', async () => {
    const name = uniqueName();
    const first = new IndexedDb<TestDb>(name, { migrations: [TEST_MIGRATIONS[0]] });

    await first.store('todos').putAll([{ title: 'a', done: 0 }, { title: 'b', done: 1 }]);
    first.close();

    const createTodos = vi.fn(TEST_MIGRATIONS[0]);
    const second = new IndexedDb<TestDb>(name, {
      migrations: [
        createTodos,
        m => m.update('todos', todo => ({ ...todo, title: todo.title.toUpperCase() })),
        async m => {
          m.createStore('settings');
          await m.store('settings').put(await m.store('todos').count(), 'todoCount');
        },
      ],
    });

    expect(await second.store('todos').getAll()).toEqual([{ id: 1, title: 'A', done: 0 }, { id: 2, title: 'B', done: 1 }]);
    expect(await second.store('settings').get('todoCount')).toBe(2);
    expect(createTodos).not.toHaveBeenCalled();
    second.close();
  });

  it('renames stores and deletes indexes', async () => {
    const name = uniqueName();
    const migrations: [IndexedDbMigrationStep, ...IndexedDbMigrationStep[]] = [
      m => m.createStore('notes', { keyPath: 'id' }).createIndex('byTag', 'tag'),
      m => m.renameStore('notes', 'memos').deleteIndex('byTag'),
    ];
    const db = new IndexedDb<{ memos: { key: number; value: { id: number } } }>(name, { migrations });

    await db.store('memos').put({ id: 1 });
    expect(await db.store('memos').getAll()).toEqual([{ id: 1 }]);
    db.close();
  });

  it('rolls the whole upgrade back when a step throws, and tells which step failed', async () => {
    const name = uniqueName();
    const first = new IndexedDb<TestDb>(name, { migrations: [TEST_MIGRATIONS[0]] });

    await first.store('todos').put({ title: 'kept', done: 0 });
    first.close();

    const failing = new IndexedDb<TestDb>(name, {
      migrations: [
        TEST_MIGRATIONS[0],
        m => m.createStore('settings'),
        async m => {
          await m.store('todos').clear();

          throw new Error('broken step');
        },
      ],
    });
    const error = await failing.store('settings').get('x').catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(IndexedDbMigrationError);
    expect((error as IndexedDbMigrationError).version).toBe(3);
    expect((error as Error).cause).toEqual(new Error('broken step'));
    // Later calls fail the same way
    await expect(failing.store('todos').count()).rejects.toBe(error);

    const again = new IndexedDb<TestDb>(name, { migrations: [TEST_MIGRATIONS[0]] });

    expect(await again.store('todos').getAll()).toEqual([{ id: 1, title: 'kept', done: 0 }]);
    again.close();
  });

  it('closes an older instance when a newer version opens, which then becomes outdated', async () => {
    const name = uniqueName();
    const older = new IndexedDb<TestDb>(name, { migrations: [TEST_MIGRATIONS[0]] });
    const outdated = vi.fn();

    older.outdated.then(outdated);
    await older.store('todos').count();

    const newer = new IndexedDb<TestDb>(name, { migrations: TEST_MIGRATIONS });

    expect(await newer.store('settings').count()).toBe(0);
    await flush();
    expect(outdated).toHaveBeenCalled();
    await expect(older.store('todos').count()).rejects.toBeInstanceOf(IndexedDbOutdatedError);
    newer.close();
  });

  it('is outdated at once when the database already has a newer version', async () => {
    const name = uniqueName();
    const newer = new IndexedDb<TestDb>(name, { migrations: TEST_MIGRATIONS });

    await newer.store('todos').count();
    newer.close();

    const older = new IndexedDb<TestDb>(name, { migrations: [TEST_MIGRATIONS[0]] });

    await expect(older.store('todos').count()).rejects.toBeInstanceOf(IndexedDbOutdatedError);
    await expect(older.outdated).resolves.toBeUndefined();
  });

  it('is unavailable where there is no IndexedDB', async () => {
    const db = new IndexedDb<TestDb>(uniqueName(), { migrations: TEST_MIGRATIONS, factory: undefined });

    vi.stubGlobal('indexedDB', undefined);
    await expect(db.store('todos').count()).rejects.toBeInstanceOf(IndexedDbUnavailableError);
    vi.unstubAllGlobals();
  });

  it('rejects every call after close()', async () => {
    const db = new IndexedDb<TestDb>(uniqueName(), { migrations: TEST_MIGRATIONS });

    await db.store('todos').count();
    db.close();
    await expect(db.store('todos').count()).rejects.toBeInstanceOf(IndexedDbClosedError);
  });
});
