
import { compact } from './compact';

describe('Compact Function', () => {
  it('should remove all falsy values', () => {
    const array = [0, '', undefined, NaN, null, false];
    const result = compact([...array, ...array]);
    expect(result.length).toBe(0);
  });

  it('should keep only truthy values', () => {
    const falsyValues = [0, '', undefined, NaN, null, false];
    const truthyValues = ['asd', 1, true, [], {}, Symbol()];
    const result = compact([...falsyValues, ...truthyValues]);
    expect(result).toEqual(truthyValues);
  });
});

describe('Compact Function types', () => {
  it('drops the falsy members of the element type', () => {
    const items: (string | null | undefined | false | 0 | '')[] = ['a', null, undefined, false, 0, ''];
    const compacted: string[] = compact(items);
    const tracks = [{ id: 'a' } as { id: string } | null];
    const present: { id: string }[] = compact(tracks);

    expect(compacted).toEqual(['a']);
    expect(present).toEqual([{ id: 'a' }]);
  });

  it('keeps types that are not falsy literals', () => {
    const numbers: number[] = compact([0, 1, 2] as readonly number[]);
    // @ts-expect-error `true` is the only truthy `boolean`
    const flags: false[] = compact([true, false]);

    expect(numbers).toEqual([1, 2]);
    expect(flags).toEqual([true]);
  });
});
