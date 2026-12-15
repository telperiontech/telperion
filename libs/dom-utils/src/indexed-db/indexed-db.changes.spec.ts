import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TestDb, flush, testDb, uniqueName } from '../../testing/indexed-db';
import { IndexedDbChange } from './change';
import { IndexedDb } from './indexed-db';
import { KeyRange } from './key-range';

/** Collects the changes an iteration yields until it is stopped */
const record = (changes: AsyncGenerator<IndexedDbChange>) => {
  const seen: IndexedDbChange[] = [];
  const done = (async () => {
    for await (const change of changes) seen.push(change);
  })();

  return { seen, stop: async () => (await changes.return(undefined), await done) };
};

describe('IndexedDb transactions and changes', () => {
  let name: string;
  let writer: IndexedDb<TestDb>;
  let reader: IndexedDb<TestDb>;

  beforeEach(() => {
    name = uniqueName();
    writer = testDb(name);
    reader = testDb(name);
  });

  afterEach(() => {
    writer.close();
    reader.close();
  });

  it('reports the changes of other instances once they committed, by key or range', async () => {
    const changes = record(reader.changes());
    const settings = writer.store('settings');

    await settings.put('dark', 'theme');
    await settings.delete('theme');
    await writer.store('chunks').delete(KeyRange.prefix(['v1']));
    await settings.clear();
    await flush();

    expect(changes.seen).toEqual([
      { store: 'settings', type: 'put', keys: ['theme'] },
      { store: 'settings', type: 'delete', keys: ['theme'] },
      { store: 'chunks', type: 'delete', range: { lower: ['v1'], upper: ['v1', []], lowerOpen: false, upperOpen: false } },
      { store: 'settings', type: 'delete', range: { lower: undefined, upper: undefined, lowerOpen: false, upperOpen: false } },
    ]);
    await changes.stop();
  });

  it('leaves out its own changes unless asked', async () => {
    const others = record(writer.changes());
    const all = record(writer.changes({ own: true }));

    await writer.store('settings').put(1, 'a');
    await flush();

    expect(others.seen).toEqual([]);
    expect(all.seen).toEqual([{ store: 'settings', type: 'put', keys: ['a'] }]);
    await Promise.all([others.stop(), all.stop()]);
  });

  it('keeps the writes of a transaction together, and reports them once it committed', async () => {
    const changes = record(reader.changes());
    const result = await writer.transaction(['todos', 'settings'], 'readwrite', async tx => {
      const id = await tx.store('todos').put({ title: 'a', done: 0 });

      await tx.store('settings').put(id, 'lastTodo');

      return id;
    });

    await flush();
    expect(result).toBe(1);
    expect(await reader.store('settings').get('lastTodo')).toBe(1);
    expect(changes.seen).toEqual([
      { store: 'todos', type: 'put', keys: [1] },
      { store: 'settings', type: 'put', keys: ['lastTodo'] },
    ]);
    await changes.stop();
  });

  it('rolls a transaction back when its body throws, and reports nothing', async () => {
    const changes = record(reader.changes());

    await expect(writer.transaction(['settings'], 'readwrite', async tx => {
      await tx.store('settings').put(1, 'a');

      throw new Error('changed my mind');
    })).rejects.toThrow('changed my mind');

    await flush();
    expect(await reader.store('settings').get('a')).toBeUndefined();
    expect(changes.seen).toEqual([]);
    await changes.stop();
  });

  it('ends the iteration when the instance closes', async () => {
    const changes = reader.changes();
    const next = changes.next();

    reader.close();
    expect((await next).done).toBe(true);
  });

  it('closes its channel when the instance had already closed', async () => {
    const close = vi.spyOn(BroadcastChannel.prototype, 'close');

    reader.close();
    close.mockClear();

    const changes = reader.changes();

    expect((await changes.next()).done).toBe(true);
    expect(close).toHaveBeenCalled();
    close.mockRestore();
  });
});
