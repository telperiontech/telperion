import { ShardedMap } from './sharded-map';

describe('ShardedMap', () => {
  const entries = Array.from({ length: 500 }, (_, i): [string, number] => [`prj/room-${i}`, i]);

  it('sets, replaces, reads and deletes like a Map without changing earlier versions', () => {
    const empty = ShardedMap.empty<string, number>();
    const one = empty.set('a', 1);
    const two = one.set('b', 2);
    const replaced = two.set('a', 10);
    const deleted = replaced.delete('b');

    expect([empty.size, one.size, two.size, replaced.size, deleted.size]).toEqual([0, 1, 2, 2, 1]);
    expect(one.get('a')).toBe(1);
    expect(two.get('a')).toBe(1);
    expect(replaced.get('a')).toBe(10);
    expect(deleted.has('b')).toBe(false);
    expect(replaced.has('b')).toBe(true);
    expect(empty.get('a')).toBeUndefined();
    expect(new Map(two)).toEqual(new Map([['a', 1], ['b', 2]]));
  });

  it('returns the same instance when nothing changes', () => {
    const map = ShardedMap.from([['a', 1]]);
    expect(map.delete('missing')).toBe(map);
    expect(map.set('a', 1)).toBe(map);
    expect(map.set('a', 2)).not.toBe(map);
  });

  it('iterates the same entries as a Map, through every iterator', () => {
    const map = ShardedMap.from(entries);
    const expected = new Map(entries);
    const visited: [string, number][] = [];
    map.forEach((value, key, owner) => {
      expect(owner).toBe(map);
      visited.push([key, value]);
    });

    expect(map.size).toBe(500);
    expect(new Map(map)).toEqual(expected);
    expect(new Map(map.entries())).toEqual(expected);
    expect(new Map(visited)).toEqual(expected);
    expect([...map.keys()].sort()).toEqual([...expected.keys()].sort());
    expect([...map.values()].sort((a, b) => a - b)).toEqual([...expected.values()]);
  });

  it('copies only the shard holding the key and shares the others', () => {
    const map = ShardedMap.from(Array.from({ length: 6400 }, (_, i): [string, number] => [`key-${i}`, i]));
    const shardSize = [...map].filter(([key]) => ShardedMap.fnv1a(key) % ShardedMap.DEFAULT_SHARDS === ShardedMap.fnv1a('key-0') % ShardedMap.DEFAULT_SHARDS).length;
    // `new Map(shard)` adds every copied entry through Map.prototype.set
    const copies = jest.spyOn(Map.prototype, 'set');
    const next = map.set('key-0', -1);
    const calls = copies.mock.calls.length;
    copies.mockRestore();

    expect(calls).toBe(shardSize + 1);
    expect(shardSize).toBeLessThan(map.size / 20);
    expect(next.get('key-0')).toBe(-1);
    expect(map.get('key-0')).toBe(0);
    expect(next.size).toBe(map.size);
  });

  it('keeps entry objects by reference across versions (structural sharing)', () => {
    const values = Array.from({ length: 200 }, (_, i) => ({ i }));
    const map = ShardedMap.from(values.map((value, i): [number, { i: number }] => [i, value]), { shards: 8 });
    const next = map.set(0, { i: -1 }).delete(1);

    values.slice(2).forEach((value, i) => expect(next.get(i + 2)).toBe(value));
    expect(next.size).toBe(199);
  });

  it('takes a custom hash and shard count for object keys', () => {
    const alice = { id: 'alice' };
    const bob = { id: 'bob' };
    const map = ShardedMap.empty<{ id: string }, number>({ shards: 4, hash: (user) => ShardedMap.fnv1a(user.id) })
      .set(alice, 1)
      .set(bob, 2);

    expect(map.get(alice)).toBe(1);
    expect(map.get({ id: 'alice' })).toBeUndefined();
    expect(map.delete(bob).has(bob)).toBe(false);
  });

  it('treats keys by SameValueZero like a Map', () => {
    const map = ShardedMap.empty<number, string>().set(NaN, 'nan').set(0, 'zero');
    expect(map.get(NaN)).toBe('nan');
    expect(map.get(-0)).toBe('zero');
    expect(map.delete(NaN).delete(-0).size).toBe(0);
  });

  it('hashes with 32-bit FNV-1a', () => {
    expect(ShardedMap.fnv1a('')).toBe(0x811c9dc5);
    expect(ShardedMap.fnv1a('a')).toBe(0xe40c292c);
    expect(ShardedMap.fnv1a('foobar')).toBe(0xbf9cf968);
  });

  it('is tagged ShardedMap', () => {
    expect(Object.prototype.toString.call(ShardedMap.empty())).toBe('[object ShardedMap]');
  });
});
