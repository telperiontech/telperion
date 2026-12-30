/**
 * Whether two field values mean the same to the person who filled them in. Nothing filled in (`null`, `undefined`,
 * `''`, `false`, an empty array, an object with only such values) is one and the same value.
 *
 * Unlike `jsonEqual` of `@telperion/js-utils` it tells two dates apart (by their `toJSON()`), and compares what has no
 * JSON form, such as a `File`, by identity.
 */
export function same(a: unknown, b: unknown): boolean {
  const [x, y] = [filled(a), filled(b)];

  return Object.is(x, y) || (isPlain(x) && isPlain(y) && Array.isArray(x) === Array.isArray(y) && sameItems(x, y));
}

type Items = Readonly<Record<string, unknown>>;

function sameItems(x: Items, y: Items): boolean {
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every(key => same(x[key], y[key]))
    // ['a'] is not ['a', '']: the items of a list count, also the empty ones
    && (!Array.isArray(x) || x.length === (y as unknown as unknown[]).length);
}

/** The value, or `null` when nothing is filled in; a date and its like as their JSON form */
function filled(value: unknown): unknown {
  const plain = hasJson(value) ? value.toJSON() : value;
  const empty = plain === undefined || plain === '' || plain === false
    || (isPlain(plain) && (Array.isArray(plain) ? !plain.length : Object.values(plain).every(item => filled(item) === null)));

  return empty ? null : plain;
}

function hasJson(value: unknown): value is { toJSON(): unknown } {
  return typeof (value as { toJSON?: unknown } | null | undefined)?.toJSON === 'function';
}

/** An array, or an object that is no instance of a class */
function isPlain(value: unknown): value is Items {
  return typeof value === 'object' && value !== null
    && (Array.isArray(value) || [Object.prototype, null].includes(Object.getPrototypeOf(value)));
}

/** Whether two sets of fields hold the very same values */
export function identical<Fields extends object>(x: Fields, y: Fields): boolean {
  const [xs, ys] = [Object.entries(x), new Map(Object.entries(y))];

  return xs.length === ys.size && xs.every(([key, value]) => ys.has(key) && Object.is(value, ys.get(key)));
}
