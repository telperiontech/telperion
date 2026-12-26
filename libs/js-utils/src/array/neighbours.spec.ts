import { neighbours } from './neighbours';

describe('Neighbours Function', () => {
  it.each([
    ['b', 'a', 'c'],
    ['a', undefined, 'b'],
    ['c', 'b', undefined],
    ['missing', undefined, undefined],
    [undefined, undefined, undefined],
  ])('should find what is around %j', (item, previous, next) => {
    expect(neighbours(['a', 'b', 'c'], item)).toEqual({ previous, next });
  });

  it('should find nothing around the only item, or in an empty list', () => {
    expect(neighbours(['a'], 'a')).toEqual({ previous: undefined, next: undefined });
    expect(neighbours<string>([], 'a')).toEqual({ previous: undefined, next: undefined });
  });

  it('should compare by identity and take a readonly list', () => {
    const pages: readonly { path: string }[] = Object.freeze([{ path: '' }, { path: 'server' }]);

    expect(neighbours(pages, pages[1]).previous).toBe(pages[0]);
    expect(neighbours(pages, { path: 'server' }).previous).toBeUndefined();
  });

  it('should look around the first occurrence', () => {
    expect(neighbours([1, 2, 3, 2, 4], 2)).toEqual({ previous: 1, next: 3 });
  });
});
