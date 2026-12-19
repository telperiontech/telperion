import { KeyedMap } from './keyed-map';

describe('KeyedMap', () => {
  interface Point { x: number; y: number }

  const byXY = ({ x, y }: Point) => `${x},${y}`;
  const empty = () => KeyedMap.empty<Point, string>(byXY);

  it('finds a value by an equal key that is another object', () => {
    const map = empty().set({ x: 1, y: 2 }, 'a');

    expect(map.get({ x: 1, y: 2 })).toBe('a');
    expect(map.has({ x: 1, y: 2 })).toBe(true);
    expect(map.has({ x: 2, y: 1 })).toBe(false);
  });

  it('never changes: set and delete return new maps', () => {
    const one = empty().set({ x: 0, y: 0 }, 'a');
    const two = one.set({ x: 1, y: 0 }, 'b');
    const none = two.delete({ x: 0, y: 0 }).delete({ x: 1, y: 0 });

    expect([one.size, two.size, none.size]).toEqual([1, 2, 0]);
    expect(one.has({ x: 1, y: 0 })).toBe(false);
  });

  it('returns the same map when nothing changes', () => {
    const map = empty().set({ x: 0, y: 0 }, 'a');

    expect(map.set({ x: 0, y: 0 }, 'a')).toBe(map);
    expect(map.delete({ x: 9, y: 9 })).toBe(map);
    expect(map.set({ x: 0, y: 0 }, 'b')).not.toBe(map);
  });

  it('keeps insertion order and the keys as set, also for an entry set again', () => {
    const first = { x: 0, y: 0 };
    const again = { x: 0, y: 0 };
    const map = empty().set(first, 'a').set({ x: 1, y: 0 }, 'b').set(again, 'c');

    expect([...map]).toEqual([[again, 'c'], [{ x: 1, y: 0 }, 'b']]);
    expect([...map.keys()][0]).toBe(again);
    expect([...map.values()]).toEqual(['c', 'b']);
  });

  it('is built from entries, later ones winning', () => {
    const map = KeyedMap.from<Point, string>([[{ x: 0, y: 0 }, 'a'], [{ x: 0, y: 0 }, 'b']], byXY);

    expect([...map.entries()]).toEqual([[{ x: 0, y: 0 }, 'b']]);
  });

  it('copies to a Map and visits entries with forEach', () => {
    const map = empty().set({ x: 0, y: 0 }, 'a');
    const seen: unknown[] = [];

    map.forEach((value, key, from) => seen.push([value, key, from]));

    expect(new Map(map).get(map.keys().next().value as Point)).toBe('a');
    expect(seen).toEqual([['a', { x: 0, y: 0 }, map]]);
  });

  it('compares ids by SameValueZero, like a Map', () => {
    const map = KeyedMap.empty<number, string>(value => value).set(NaN, 'nan').set(0, 'zero');

    expect(map.get(NaN)).toBe('nan');
    expect(map.get(-0)).toBe('zero');
    expect(map.delete(NaN).delete(-0).size).toBe(0);
  });

  it('is tagged KeyedMap', () => {
    expect(Object.prototype.toString.call(empty())).toBe('[object KeyedMap]');
  });
});
