const RANK_PATTERN = /^[0-9A-Za-z]*[1-9A-Za-z]$/;

/**
 * #### Is Rank
 *
 * Whether a string is a well-formed fractional rank, as {@link rankBetween} and {@link ranksAfter} create and accept:
 * one or more base-62 digits (`0-9`, `A-Z`, `a-z`) that do not end in `0`
 *
 * Use it to validate ranks that come from outside, e.g. a request body, before passing them to `rankBetween`.
 *
 * * * *
 * Example:
 * ```typescript
 * import { isRank } from "@telperion/js-utils/rank";
 *
 * isRank('V'); // true
 * isRank('a0V'); // true
 * isRank('V0'); // false, ends in 0
 * isRank('V-'); // false, not a base-62 digit
 * isRank(''); // false
 * ```
 * * * *
 * @param value The string to check
 * @returns `true` when the value is a well-formed rank
 */
export function isRank(value: string): boolean {
  return RANK_PATTERN.test(value);
}
