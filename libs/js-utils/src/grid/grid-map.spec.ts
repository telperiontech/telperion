import { GridMap } from './grid-map';

describe('GridMap', () => {
  const pages = () => GridMap.fromJSON({ '0,0': 'home', '1,0': 'news', '1,1': 'mail' });

  it('keys cells as "x,y" and reads them back', () => {
    expect(GridMap.key({ x: -2, y: 3 })).toBe('-2,3');
    expect(GridMap.point('-2,3')).toEqual({ x: -2, y: 3 });
  });

  it('finds a value by an equal point', () => {
    expect(pages().get({ x: 1, y: 1 })).toBe('mail');
    expect(pages().has({ x: 2, y: 2 })).toBe(false);
  });

  it('steps in every direction, by one or more', () => {
    expect(GridMap.step({ x: 0, y: 0 }, 'right')).toEqual({ x: 1, y: 0 });
    expect(GridMap.step({ x: 0, y: 0 }, 'up-left', 2)).toEqual({ x: -2, y: -2 });
    expect(GridMap.AROUND.map(direction => GridMap.key(GridMap.step({ x: 0, y: 0 }, direction))))
      .toEqual(['0,-1', '1,-1', '1,0', '1,1', '0,1', '-1,1', '-1,0', '-1,-1']);
  });

  it('tells the direction of one step, by the sides or with the corners', () => {
    expect(GridMap.direction({ x: 0, y: 0 }, { x: 0, y: 1 })).toBe('down');
    expect(GridMap.direction({ x: 0, y: 0 }, { x: 1, y: 1 })).toBeUndefined();
    expect(GridMap.direction({ x: 0, y: 0 }, { x: 1, y: 1 }, GridMap.AROUND)).toBe('down-right');
    expect(GridMap.direction({ x: 0, y: 0 }, { x: 2, y: 0 })).toBeUndefined();
  });

  it('lists the filled neighbours of a cell', () => {
    expect(pages().neighbours({ x: 1, y: 0 })).toEqual([{ x: 1, y: 1 }, { x: 0, y: 0 }]);
    expect(pages().neighbours({ x: 0, y: 0 })).toEqual([{ x: 1, y: 0 }]);
    expect(pages().neighbours({ x: 0, y: 0 }, GridMap.AROUND)).toEqual([{ x: 1, y: 0 }, { x: 1, y: 1 }]);
  });

  it('measures the bounds of the filled cells', () => {
    expect(pages().set({ x: -1, y: 4 }, 'far').bounds()).toEqual({ left: -1, top: 0, right: 1, bottom: 4 });
    expect(GridMap.empty().bounds()).toBeUndefined();
  });

  it('tells whether the cells form one piece, by the sides or with the corners', () => {
    expect(pages().connected()).toBe(true);
    expect(pages().delete({ x: 1, y: 0 }).connected()).toBe(false);
    expect(pages().delete({ x: 1, y: 0 }).connected(GridMap.AROUND)).toBe(true);
    expect(GridMap.empty().connected()).toBe(true);
  });

  it('never changes, and returns the same grid when nothing changes', () => {
    const grid = pages();

    expect(grid.set({ x: 5, y: 5 }, 'x').size).toBe(4);
    expect(grid.size).toBe(3);
    expect(grid.set({ x: 0, y: 0 }, 'home')).toBe(grid);
    expect(grid.delete({ x: 9, y: 9 })).toBe(grid);
  });

  it('sorts the cells in reading order', () => {
    const grid = GridMap.from([[{ x: 1, y: 1 }, 'c'], [{ x: 1, y: 0 }, 'b'], [{ x: 0, y: 1 }, 'd'], [{ x: 0, y: 0 }, 'a']]);

    expect(grid.sorted().map(([, value]) => value)).toEqual(['a', 'b', 'd', 'c']);
  });

  it('stores as { "x,y": value } and back, in insertion order', () => {
    const json = JSON.stringify(pages().set({ x: 0, y: 1 }, 'photos'));

    expect(json).toBe('{"0,0":"home","1,0":"news","1,1":"mail","0,1":"photos"}');
    expect([...GridMap.fromJSON(JSON.parse(json)).values()]).toEqual(['home', 'news', 'mail', 'photos']);
  });

  it('reads like a Map', () => {
    const seen: unknown[] = [];

    pages().forEach((value, point) => seen.push([point, value]));

    expect(seen).toEqual([...new Map(pages())]);
    expect(Object.prototype.toString.call(pages())).toBe('[object GridMap]');
  });
});
