import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { TestDb, collect, flush, testDb } from '../../testing/indexed-db';
import { IndexedDb } from './indexed-db';
import { KeyRange } from './key-range';

describe('IndexedDbReader iterations', () => {
  let db: IndexedDb<TestDb>;

  beforeEach(async () => {
    db = testDb();
    await db.store('todos').putAll(Array.from({ length: 7 }, (_, index) => ({ title: `t${index + 1}`, done: index % 2 })));
  });

  afterEach(() => {
    db.close();
  });

  it('visits every record once across batches', async () => {
    const todos = db.store('todos');

    expect((await collect(todos.values({ batchSize: 3 }))).map(todo => todo.id)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(await collect(todos.keys({ batchSize: 2 }))).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect((await collect(todos.entries({ batchSize: 7 }))).map(([key, todo]) => [key, todo.title])).toEqual(
      [1, 2, 3, 4, 5, 6, 7].map(id => [id, `t${id}`]),
    );
  });

  it('walks a range in either direction', async () => {
    const todos = db.store('todos');

    expect(await collect(todos.keys({ query: IDBKeyRange.bound(2, 5), direction: 'prev', batchSize: 2 }))).toEqual([5, 4, 3, 2]);
    expect(await collect(todos.keys({ query: 3 }))).toEqual([3]);
  });

  it('keeps the records of one index key apart across batches, forwards and backwards', async () => {
    const byDone = db.store('todos').index('byDone');

    // done: 0 → 1, 3, 5, 7; done: 1 → 2, 4, 6
    expect(await collect(byDone.keys({ batchSize: 1 }))).toEqual([1, 3, 5, 7, 2, 4, 6]);
    expect(await collect(byDone.keys({ batchSize: 2, direction: 'prev' }))).toEqual([6, 4, 2, 7, 5, 3, 1]);
    expect(await collect(byDone.keys({ batchSize: 1, direction: 'nextunique' }))).toEqual([1, 2]);
    expect(await collect(byDone.keys({ batchSize: 1, direction: 'prevunique' }))).toEqual([2, 1]);
  });

  it('lets the loop wait for anything between records', async () => {
    const titles: string[] = [];

    for await (const todo of db.store('todos').values({ batchSize: 2 })) {
      await flush(1);
      titles.push(todo.title);
    }

    expect(titles).toHaveLength(7);
  });

  it('ends when the signal aborts or the loop breaks', async () => {
    const controller = new AbortController();
    const seen: number[] = [];

    for await (const key of db.store('todos').keys({ batchSize: 2, signal: controller.signal })) {
      seen.push(key);

      if (key === 3) controller.abort();
    }

    expect(seen).toEqual([1, 2, 3]);

    const keys = db.store('todos').keys();

    expect((await keys.next()).value).toBe(1);
    await keys.return();
    expect((await keys.next()).done).toBe(true);
  });

  it('reads compound keys by prefix', async () => {
    const chunks = db.store('chunks');

    await chunks.putAll([0, 1, 2].map(index => ({ contentId: 'v1', index, lastAccess: index, data: '' })));
    await chunks.put({ contentId: 'v2', index: 0, lastAccess: 0, data: '' });

    expect(await collect(chunks.keys({ query: KeyRange.prefix(['v1']), batchSize: 2 }))).toEqual([['v1', 0], ['v1', 1], ['v1', 2]]);
  });
});
