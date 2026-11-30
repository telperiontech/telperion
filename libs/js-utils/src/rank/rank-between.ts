import { isRank } from '@telperion/js-utils/rank/is-rank';

/**
 * Base-62 digits in code unit order, so ranks compare digit by digit with plain `<`
 */
const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

/**
 * The midpoint of two fractional parts: `a` (`''` is zero) and `b` (`null` is one)
 */
function midpoint(a: string, b: string | null): string {
  const [aHead = '0', ...aRest] = a;
  const [bHead, ...bRest] = b ?? '';

  if (bHead !== undefined && aHead === bHead) {
    return bHead + midpoint(aRest.join(''), bRest.join(''));
  }

  const low = DIGITS.indexOf(aHead);
  const high = bHead === undefined ? DIGITS.length : DIGITS.indexOf(bHead);

  return high - low > 1
    ? DIGITS.charAt(Math.round((low + high) / 2))
    : bRest.length > 0
      ? (bHead ?? '')
      : aHead + midpoint(aRest.join(''), null);
}

/**
 * #### Rank Between
 *
 * Creates a fractional rank between two others, for user-defined order (e.g. dragging a card between two cards):
 * moving an item rewrites only that item's rank, and a new rank always fits between any two ranks.
 *
 * Ranks are strings of base-62 digits (`0-9`, `A-Z`, `a-z`) that never end in `0`, so there is always room below them.
 * They are the fractional part of the keys of rocicorp's
 * [`fractional-indexing`](https://github.com/rocicorp/fractional-indexing), without its integer part.
 *
 * Ranks compare by plain `<` and `Array.prototype.sort()` (UTF-16 code units), **not** `localeCompare`.
 * In SQL, sort them with a byte-order collation, e.g. `ORDER BY rank COLLATE "C"` in PostgreSQL,
 * because locale collations ignore case and would put `a` next to `A`.
 *
 * * * *
 * Example:
 * ```typescript
 * import { rankBetween } from "@telperion/js-utils/rank";
 *
 * rankBetween(null, null); // 'V', the first rank of an empty list
 * rankBetween('V', null); // 'l', after the last item
 * rankBetween(null, 'V'); // 'G', before the first item
 * rankBetween('V', 'W'); // 'VV', between two items
 * rankBetween('W', 'V'); // throws, the bounds are reversed
 * ```
 * * * *
 * @param a The rank to come after, or `null` for the start of the list
 * @param b The rank to come before, or `null` for the end of the list
 * @returns A rank `r` with `a < r < b`
 * @throws {Error} When a rank is malformed (see {@link isRank}) or `a >= b`
 */
export function rankBetween(a: string | null, b: string | null): string {
  if ((a !== null && !isRank(a)) || (b !== null && !isRank(b))) {
    throw new Error(`Malformed rank: expected base-62 digits not ending in 0, got ${JSON.stringify(a)} and ${JSON.stringify(b)}`);
  }

  if (a !== null && b !== null && a >= b) {
    throw new Error(`Rank ${JSON.stringify(a)} is not below ${JSON.stringify(b)}`);
  }

  return midpoint(a ?? '', b);
}
