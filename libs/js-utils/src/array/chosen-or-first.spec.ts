import { chosenOrFirst } from './chosen-or-first';

describe('chosenOrFirst', () => {
  const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const id = (item: { id: string }) => item.id;

  it('should return the chosen item', () => {
    expect(chosenOrFirst(items, 'b', id)).toBe(items[1]);
  });

  it('should return the first item when the choice is not in the list', () => {
    expect(chosenOrFirst(items, 'z', id)).toBe(items[0]);
  });

  it('should return the first item when nothing is chosen', () => {
    expect(chosenOrFirst(items, null, id)).toBe(items[0]);
    expect(chosenOrFirst(items, undefined, id)).toBe(items[0]);
  });

  it('should return null for an empty list', () => {
    expect(chosenOrFirst([], 'a', id)).toBeNull();
  });

  it('should compare any key type', () => {
    const rows = [{ n: 1 }, { n: 2 }];

    expect(chosenOrFirst(rows, 2, row => row.n)).toBe(rows[1]);
  });

  it('should keep a falsy item that was chosen', () => {
    expect(chosenOrFirst([1, 0], 0, value => value)).toBe(0);
  });
});
