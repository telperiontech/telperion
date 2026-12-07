import { Lattice } from '@telperion/js-utils/lattice/lattice';

/**
 * Checks the lattice laws on every pair and triple of the samples: meet and join are commutative, associative
 * and idempotent, absorb each other, and `within` agrees with both
 */
function expectLaws<T>(lattice: Lattice<T>, samples: readonly NoInfer<T>[]): void {
  const same = (a: T, b: T) => expect(lattice.equals(a, b)).toBe(true);

  samples.forEach(a => {
    same(lattice.meet(a, a), a);
    same(lattice.join(a, a), a);
    expect(lattice.accepts(a)).toBe(true);
    samples.forEach(b => {
      same(lattice.meet(a, b), lattice.meet(b, a));
      same(lattice.join(a, b), lattice.join(b, a));
      same(lattice.meet(a, lattice.join(a, b)), a);
      same(lattice.join(a, lattice.meet(a, b)), a);
      expect(lattice.within(b, a)).toBe(lattice.equals(lattice.join(a, b), b));
      samples.forEach(c => {
        same(lattice.meet(lattice.meet(a, b), c), lattice.meet(a, lattice.meet(b, c)));
        same(lattice.join(lattice.join(a, b), c), lattice.join(a, lattice.join(b, c)));
      });
    });
  });
}

describe('Lattice', () => {
  describe('and', () => {
    it('should narrow to false', () => {
      expect(Lattice.and.meet(true, false)).toBe(false);
      expect(Lattice.and.join(true, false)).toBe(true);
      expect(Lattice.and.within(true, false)).toBe(true);
      expect(Lattice.and.within(false, true)).toBe(false);
    });

    it('should accept booleans only', () => {
      expect([true, false, 0, 'true', null].map(Lattice.and.accepts)).toEqual([true, true, false, false, false]);
    });

    it('should keep the laws', () => expectLaws(Lattice.and, [true, false]));
  });

  describe('or', () => {
    it('should narrow to true', () => {
      expect(Lattice.or.meet(true, false)).toBe(true);
      expect(Lattice.or.within(false, true)).toBe(true);
    });

    it('should keep the laws', () => expectLaws(Lattice.or, [true, false]));
  });

  describe('min', () => {
    it('should narrow to the smaller number, with Infinity as no limit', () => {
      expect(Lattice.min.meet(10, Infinity)).toBe(10);
      expect(Lattice.min.join(10, 20)).toBe(20);
      expect(Lattice.min.within(10, 20)).toBe(false);
      expect(Lattice.min.within(Infinity, 20)).toBe(true);
    });

    it('should accept numbers but NaN', () => {
      expect([1, -1.5, Infinity, NaN, '1'].map(Lattice.min.accepts)).toEqual([true, true, true, false, false]);
    });

    it('should keep the laws', () => expectLaws(Lattice.min, [-1, 0, 2.5, 10, Infinity]));
  });

  describe('max', () => {
    it('should narrow to the greater number', () => {
      expect(Lattice.max.meet(8, 12)).toBe(12);
      expect(Lattice.max.within(8, 12)).toBe(true);
      expect(Lattice.max.within(12, 8)).toBe(false);
    });

    it('should keep the laws', () => expectLaws(Lattice.max, [-Infinity, 0, 8, 12]));
  });

  describe('order', () => {
    const sharing = Lattice.order(['public', 'organization', 'private']);

    it('should narrow to the later value', () => {
      expect(sharing.meet('public', 'organization')).toBe('organization');
      expect(sharing.join('private', 'organization')).toBe('organization');
      expect(sharing.within('organization', 'private')).toBe(true);
      expect(sharing.within('organization', 'public')).toBe(false);
    });

    it('should accept the listed values only', () => {
      expect(['public', 'private', 'everyone', 1].map(sharing.accepts)).toEqual([true, true, false, false]);
    });

    it('should describe the order', () => {
      expect(sharing.description).toBe('"public" > "organization" > "private"');
    });

    it('should keep the laws', () => expectLaws(sharing, ['public', 'organization', 'private']));
  });

  describe('intersection', () => {
    const types = Lattice.intersection((value): value is string => typeof value === 'string');

    it('should narrow to the common items, in the order of the first list, without repeats', () => {
      expect(types.meet(['pdf', 'png', 'jpg', 'png'], ['jpg', 'png'])).toEqual(['png', 'jpg']);
      expect(types.join(['pdf'], ['png', 'pdf'])).toEqual(['pdf', 'png']);
    });

    it('should compare as sets', () => {
      expect(types.equals(['a', 'b'], ['b', 'a', 'a'])).toBe(true);
      expect(types.equals(['a'], ['a', 'b'])).toBe(false);
      expect(types.within(['a', 'b'], ['b'])).toBe(true);
      expect(types.within(['a'], ['a', 'b'])).toBe(false);
    });

    it('should accept lists of valid items', () => {
      expect([[], ['a'], ['a', 1], 'a', null].map(types.accepts)).toEqual([true, true, false, false, false]);
      expect(Lattice.intersection().accepts([1, 'a', null])).toBe(true);
    });

    it('should keep the laws', () => expectLaws(types, [[], ['a'], ['b'], ['a', 'b'], ['a', 'b', 'c']]));
  });

  describe('union', () => {
    const blocked = Lattice.union<string>();

    it('should narrow to every item of both lists', () => {
      expect(blocked.meet(['a.example'], ['b.example'])).toEqual(['a.example', 'b.example']);
      expect(blocked.join(['a.example', 'b.example'], ['b.example'])).toEqual(['b.example']);
      expect(blocked.within(['a.example'], ['a.example', 'b.example'])).toBe(true);
    });

    it('should keep the laws', () => expectLaws(blocked, [[], ['a'], ['b'], ['a', 'b']]));
  });

  describe('record', () => {
    const limits = Lattice.record({
      members: Lattice.min,
      guests: Lattice.and,
      security: Lattice.record({ passwordMin: Lattice.max }),
    });

    it('should meet key by key, keeping the keys either record sets', () => {
      expect(limits.meet({ members: 50, security: { passwordMin: 8 } }, { members: 10, guests: false, security: { passwordMin: 12 } })).toEqual({
        members: 10,
        guests: false,
        security: { passwordMin: 12 },
      });
    });

    it('should join key by key, keeping only the keys both records set', () => {
      expect(limits.join({ members: 50, guests: false }, { members: 10 })).toEqual({ members: 50 });
    });

    it('should treat a missing key as no limit', () => {
      expect(limits.within({}, { members: 10 })).toBe(true);
      expect(limits.within({ members: 10 }, {})).toBe(false);
      expect(limits.within({ members: 10 }, { members: 5, guests: true })).toBe(true);
    });

    it('should accept records with known keys and valid values only', () => {
      expect([{}, { members: 1 }, { members: '1' }, { other: 1 }, { security: { passwordMin: 8 } }, null, []].map(limits.accepts)).toEqual([
        true,
        true,
        false,
        false,
        true,
        false,
        false,
      ]);
    });

    it('should compare key by key', () => {
      expect(limits.equals({ members: 1, guests: true }, { guests: true, members: 1 })).toBe(true);
      expect(limits.equals({ members: 1 }, { members: 1, guests: true })).toBe(false);
    });

    it('should keep the laws', () =>
      expectLaws(limits, [{}, { members: 1 }, { members: 5, guests: true }, { guests: false }, { security: { passwordMin: 8 } }, { members: 1, security: {} }]));
  });

  describe('meetAll and joinAll', () => {
    it('should fold every value, and give undefined for none', () => {
      expect(Lattice.min.meetAll([5, 3, 9])).toBe(3);
      expect(Lattice.min.joinAll([5, 3, 9])).toBe(9);
      expect(Lattice.min.meetAll([])).toBeUndefined();
      expect(Lattice.min.joinAll([])).toBeUndefined();
    });
  });

  describe('meetSourced', () => {
    it('should name the last source that narrowed the value', () => {
      expect(
        Lattice.min.meetSourced([
          { value: 100, source: 'env' },
          { value: 20, source: 'plan' },
          { value: 50, source: 'organization' },
        ]),
      ).toEqual({ value: 20, source: 'plan' });
    });

    it('should keep the earlier source of equal values', () => {
      expect(Lattice.min.meetSourced([{ value: 20, source: 'plan' }, { value: 20, source: 'organization' }])).toEqual({ value: 20, source: 'plan' });
    });

    it('should name the later source when the meet is neither value', () => {
      expect(Lattice.intersection<string>().meetSourced([{ value: ['a', 'b'], source: 'plan' }, { value: ['b', 'c'], source: 'team' }])).toEqual({
        value: ['b'],
        source: 'team',
      });
    });

    it('should keep a null source', () => {
      expect(Lattice.min.meetSourced([{ value: 1, source: null }, { value: 5, source: 'team' }])).toEqual({ value: 1, source: null });
    });

    it('should give undefined for no values', () => {
      expect(Lattice.min.meetSourced([])).toBeUndefined();
    });
  });

  describe('refine', () => {
    const atLeastTwo = Lattice.min.refine('whole number ≥ 2', value => Number.isInteger(value) && value >= 2);

    it('should accept fewer values and keep meet and join', () => {
      expect([2, 8, 1, 2.5, '3'].map(atLeastTwo.accepts)).toEqual([true, true, false, false, false]);
      expect(atLeastTwo.meet(4, 8)).toBe(4);
      expect(atLeastTwo.description).toBe('whole number ≥ 2');
    });
  });

  describe('a custom lattice', () => {
    it('should compare with Object.is unless it gives equals', () => {
      const custom = new Lattice<number>({ description: 'n', meet: Math.min, join: Math.max, accepts: (value): value is number => typeof value === 'number' });

      expect(custom.equals(NaN, NaN)).toBe(true);
      expect(custom.equals(0, -0)).toBe(false);
      expect(custom.dual().meet(1, 2)).toBe(2);
    });
  });
});
