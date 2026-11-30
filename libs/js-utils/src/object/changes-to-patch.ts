/**
 * The patch {@link changesToPatch} creates: the next value of each change
 */
export type ChangesPatch<C extends object> = {
  [Key in keyof C]: NonNullable<C[Key]> extends readonly [unknown, infer Next] ? Next : never;
};

/**
 * #### Changes To Patch
 *
 * Turns `[previous, next]` pairs, as {@link changedProperties} returns them, into a patch of the next values,
 * e.g. to update only the properties that changed
 *
 * * * *
 * Example:
 * ```typescript
 * import { changesToPatch } from "@telperion/js-utils/object";
 *
 * changesToPatch({ title: ['Draft', 'Final'], tags: [[], ['docs']] }); // { title: 'Final', tags: ['docs'] }
 * ```
 * * * *
 * @param changes `[previous, next]` pairs by property name
 * @returns The next value of each property
 */
export function changesToPatch<C extends { readonly [key: string]: readonly [unknown, unknown] | undefined }>(changes: C): ChangesPatch<C> {
  return Object.fromEntries(
    Object.entries(changes).flatMap(([key, change]) => (change === undefined ? [] : [[key, change[1]]])),
  ) as ChangesPatch<C>;
}
