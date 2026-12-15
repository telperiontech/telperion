import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { Chunk, TestDb, testDb } from '../../testing/indexed-db';
import { IndexedDb } from './indexed-db';
import { KeyRange } from './key-range';

const chunk = (contentId: string, index: number, lastAccess = index): Chunk => ({ contentId, index, lastAccess, data: `${contentId}#${index}` });

describe('IndexedDbStore', () => {
  let db: IndexedDb<TestDb>;

  beforeEach(() => {
    db = testDb();
  });

  afterEach(() => {
    db.close();
  });

  it('adds, puts, gets and deletes records', async () => {
    const todos = db.store('todos');
    const id = await todos.add({ title: 'a', done: 0 });

    await expect(todos.add({ id, title: 'again', done: 0 })).rejects.toMatchObject({ name: 'ConstraintError' });
    await todos.put({ id, title: 'b', done: 1 });
    expect(await todos.get(id)).toEqual({ id, title: 'b', done: 1 });
    expect(await todos.getKey(id)).toBe(id);

    await todos.delete(id);
    expect(await todos.get(id)).toBeUndefined();
  });

  it('takes the key as an argument in a store without a key path', async () => {
    const settings = db.store('settings');

    expect(await settings.put({ theme: 'dark' }, 'ui')).toBe('ui');
    expect(await settings.get('ui')).toEqual({ theme: 'dark' });
  });

  it('writes many records in one transaction, all or none', async () => {
    const chunks = db.store('chunks', { durability: 'relaxed' });

    expect(await chunks.putAll([chunk('v1', 0), chunk('v1', 1)])).toEqual([['v1', 0], ['v1', 1]]);
    await expect(chunks.putAll([chunk('v2', 0), { contentId: 'v2' } as Chunk])).rejects.toBeDefined();
    expect(await chunks.count(KeyRange.prefix(['v2']))).toBe(0);
  });

  it('counts and deletes compound keys by prefix', async () => {
    const chunks = db.store('chunks');

    await chunks.putAll([chunk('v1', 0), chunk('v1', 1), chunk('v10', 0), chunk('v2', 0)]);

    expect(await chunks.count(KeyRange.prefix(['v1']))).toBe(2);
    expect(await chunks.getAllKeys(KeyRange.prefix(['v1']))).toEqual([['v1', 0], ['v1', 1]]);

    await chunks.delete(KeyRange.prefix(['v1']));
    expect(await chunks.getAllKeys()).toEqual([['v10', 0], ['v2', 0]]);

    await chunks.clear();
    expect(await chunks.count()).toBe(0);
  });

  it('updates and deletes records one by one, keeping those it returns as they are', async () => {
    const chunks = db.store('chunks');

    await chunks.putAll([chunk('v1', 0, 10), chunk('v1', 1, 50), chunk('v1', 2, 90)]);

    // Old ones go, recent ones stay as they are, the one in between is changed
    const changed = await chunks.update(record =>
      record.lastAccess < 20 ? undefined : record.lastAccess < 60 ? { ...record, data: 'touched' } : record,
    );

    expect(changed).toEqual({ put: [['v1', 1]], deleted: [['v1', 0]] });
    expect(await chunks.getAll()).toEqual([{ ...chunk('v1', 1, 50), data: 'touched' }, chunk('v1', 2, 90)]);
  });

  it('reads records through an index', async () => {
    const todos = db.store('todos');

    await todos.putAll([{ title: 'a', done: 0 }, { title: 'b', done: 1 }, { title: 'c', done: 1 }]);

    const byDone = todos.index('byDone');

    expect(await byDone.count(1)).toBe(2);
    expect((await byDone.getAll(1)).map(todo => todo.title)).toEqual(['b', 'c']);
    expect(await byDone.getKey(0)).toBe(1);
    expect(await byDone.get(1)).toMatchObject({ title: 'b' });
  });
});
