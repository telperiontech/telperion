import { connected } from '@telperion/js-utils/graph/connected';
import { KeyedMap } from '@telperion/js-utils/map/keyed-map';

/** A cell of a {@link GridMap}: a column `x` (growing to the right) and a row `y` (growing down), whole numbers */
export interface GridPoint {
  readonly x: number;
  readonly y: number;
}

/** The key of a cell in a {@link GridMap}'s JSON: `"x,y"` */
export type GridKey = `${number},${number}`;

/** Which way a step on a {@link GridMap} goes: one of the four sides, or one of the four corners */
export type GridDirection = 'up' | 'down' | 'left' | 'right' | 'up-left' | 'up-right' | 'down-left' | 'down-right';

/** The smallest rectangle around the cells of a {@link GridMap}, edges included */
export interface GridBounds {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/**
 * #### Grid Map
 *
 * An immutable map of values on a 2D grid of whole-number cells, a collection like `Map` with the grid's own
 * questions: the neighbours of a cell (by the four sides, or with the corners too), steps in a direction, the
 * bounds of what is filled, and whether the cells form one piece. Built on {@link KeyedMap}, with cells keyed
 * as `"x,y"`; `toJSON()` and `GridMap.fromJSON()` store it as `{ "x,y": value }`.
 *
 * `set` and `delete` return a new map; the map they were called on never changes, and they return the same
 * instance when nothing changed. Iteration yields the cells in insertion order; `sorted()` gives reading order.
 *
 * * * *
 * Example usage:
 * ```typescript
 * import { GridMap } from "@telperion/js-utils/grid";
 *
 * const pages = GridMap.fromJSON({ "0,0": "home", "1,0": "news", "1,1": "mail" });
 *
 * pages.get(GridMap.step({ x: 0, y: 0 }, "right")); // "news"
 * pages.neighbours({ x: 1, y: 0 }); // [{ x: 1, y: 1 }, { x: 0, y: 0 }]: below, then left
 * pages.bounds(); // { left: 0, top: 0, right: 1, bottom: 1 }
 * pages.delete({ x: 1, y: 0 }).connected(); // false: "mail" is cut off from "home"
 * JSON.stringify(pages.set({ x: 0, y: 1 }, "photos")); // '{"0,0":"home","1,0":"news","1,1":"mail","0,1":"photos"}'
 * ```
 * * * *
 */
export class GridMap<V> implements ReadonlyMap<GridPoint, V> {
  /** One step in each direction */
  static readonly STEPS: Readonly<Record<GridDirection, GridPoint>> = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
    'up-left': { x: -1, y: -1 },
    'up-right': { x: 1, y: -1 },
    'down-left': { x: -1, y: 1 },
    'down-right': { x: 1, y: 1 },
  };

  /** The four sides of a cell: the neighbours of a 4-connected grid, the default of every neighbour question */
  static readonly SIDES: readonly GridDirection[] = ['up', 'right', 'down', 'left'];

  /** The four sides and the four corners: the neighbours of an 8-connected grid */
  static readonly AROUND: readonly GridDirection[] = ['up', 'up-right', 'right', 'down-right', 'down', 'down-left', 'left', 'up-left'];

  readonly #cells: KeyedMap<GridPoint, V>;

  private constructor(cells: KeyedMap<GridPoint, V>) {
    this.#cells = cells;
  }

  /** An empty grid */
  static empty<V>(): GridMap<V> {
    return new GridMap(KeyedMap.empty<GridPoint, V>(GridMap.key));
  }

  /** A grid of the given cells (later entries win, as in `new Map(entries)`) */
  static from<V>(entries: Iterable<readonly [GridPoint, V]>): GridMap<V> {
    return new GridMap(KeyedMap.from(entries, GridMap.key));
  }

  /** The grid stored by {@link GridMap#toJSON}: `{ "x,y": value }`, in the order of the object's keys */
  static fromJSON<V>(json: Readonly<Record<string, V>>): GridMap<V> {
    return GridMap.from(Object.entries(json).map(([key, value]) => [GridMap.point(key), value] as const));
  }

  /** The key of a cell: `"x,y"` */
  static key({ x, y }: GridPoint): GridKey {
    return `${x},${y}`;
  }

  /** The cell of a key `"x,y"` */
  static point(key: string): GridPoint {
    const [x, y] = key.split(',').map(Number);

    return { x, y };
  }

  /** The cell `by` steps (default 1) from `point` in `direction` */
  static step({ x, y }: GridPoint, direction: GridDirection, by = 1): GridPoint {
    const step = GridMap.STEPS[direction];

    return { x: x + step.x * by, y: y + step.y * by };
  }

  /**
   * Which way one step goes from `from` to `to`, among `directions` (default {@link GridMap.SIDES});
   * `undefined` when `to` is not one step away.
   */
  static direction(from: GridPoint, to: GridPoint, directions: readonly GridDirection[] = GridMap.SIDES): GridDirection | undefined {
    return directions.find(direction => GridMap.key(GridMap.step(from, direction)) === GridMap.key(to));
  }

  get size(): number {
    return this.#cells.size;
  }

  get(point: GridPoint): V | undefined {
    return this.#cells.get(point);
  }

  has(point: GridPoint): boolean {
    return this.#cells.has(point);
  }

  /** A grid with `point` set to `value`; this one is unchanged. Returns this grid when it already holds that value. */
  set(point: GridPoint, value: V): GridMap<V> {
    return this.#with(this.#cells.set(point, value));
  }

  /** A grid without `point`; this one is unchanged. Returns this grid when that cell is empty. */
  delete(point: GridPoint): GridMap<V> {
    return this.#with(this.#cells.delete(point));
  }

  /**
   * The filled cells one step from `point`, in the order of `directions` (default {@link GridMap.SIDES}:
   * up, right, down, left; {@link GridMap.AROUND} adds the corners).
   */
  neighbours(point: GridPoint, directions: readonly GridDirection[] = GridMap.SIDES): GridPoint[] {
    return directions.map(direction => GridMap.step(point, direction)).filter(next => this.has(next));
  }

  /** The smallest rectangle around the filled cells, edges included; `undefined` for an empty grid */
  bounds(): GridBounds | undefined {
    const points = [...this.keys()];
    const xs = points.map(({ x }) => x);
    const ys = points.map(({ y }) => y);

    return points.length === 0
      ? undefined
      : { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
  }

  /**
   * Whether every filled cell can be reached from every other by steps to filled neighbours, in `directions`
   * (default {@link GridMap.SIDES}): one piece. An empty grid, and one cell, are connected. Linear time.
   */
  connected(directions: readonly GridDirection[] = GridMap.SIDES): boolean {
    return connected(
      [...this.keys()].map(GridMap.key),
      key => directions.map(direction => GridMap.key(GridMap.step(GridMap.point(key), direction))),
    );
  }

  /** The cells in reading order: rows from the top, then columns from the left */
  sorted(): Array<[GridPoint, V]> {
    return [...this].sort(([a], [b]) => a.y - b.y || a.x - b.x);
  }

  /** The grid as `{ "x,y": value }`, in insertion order, for `JSON.stringify` and {@link GridMap.fromJSON} */
  toJSON(): Record<GridKey, V> {
    return Object.fromEntries([...this].map(([point, value]) => [GridMap.key(point), value])) as Record<GridKey, V>;
  }

  forEach(callbackfn: (value: V, key: GridPoint, map: ReadonlyMap<GridPoint, V>) => void, thisArg?: unknown): void {
    this.#cells.forEach((value, point) => callbackfn.call(thisArg, value, point, this));
  }

  entries(): MapIterator<[GridPoint, V]> {
    return this.#cells.entries();
  }

  keys(): MapIterator<GridPoint> {
    return this.#cells.keys();
  }

  values(): MapIterator<V> {
    return this.#cells.values();
  }

  [Symbol.iterator](): MapIterator<[GridPoint, V]> {
    return this.entries();
  }

  get [Symbol.toStringTag](): string {
    return 'GridMap';
  }

  /** This grid when the cells did not change, else a grid of the new cells */
  #with(cells: KeyedMap<GridPoint, V>): GridMap<V> {
    return cells === this.#cells ? this : new GridMap(cells);
  }
}
