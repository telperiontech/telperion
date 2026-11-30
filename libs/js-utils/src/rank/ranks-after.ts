import { rankBetween } from '@telperion/js-utils/rank/rank-between';

/**
 * #### Ranks After
 *
 * Creates `count` ascending fractional ranks after a rank, e.g. to append several items to a list at once,
 * or to give ranks to existing rows. See {@link rankBetween} for what ranks are and how to sort them.
 *
 * * * *
 * Example:
 * ```typescript
 * import { ranksAfter } from "@telperion/js-utils/rank";
 *
 * ranksAfter(null, 3); // ['V', 'l', 't'], for an empty list
 * ranksAfter(lastItem.rank, newItems.length); // ranks for appended items
 * ```
 * * * *
 * @param a The rank to come after, or `null` for the start of the list
 * @param count How many ranks to create; `0` (or less) gives none
 * @returns `count` ranks, each above `a` and the one before it
 * @throws {Error} When `a` is malformed (see {@link isRank})
 */
export function ranksAfter(a: string | null, count: number): string[] {
  return Array.from({ length: Math.max(count, 0) }).reduce<string[]>((ranks) => [...ranks, rankBetween(ranks.at(-1) ?? a, null)], []);
}
