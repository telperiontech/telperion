/**
 * #### Chosen Or First
 *
 * The item whose key equals the chosen key when the list has it, else the first item, else `null`.
 * A choice that is not in the list (a stale stored id, a removed item, nothing chosen yet) falls back to
 * the first item without being cleared, so the same choice applies again once the list has it.
 *
 * * * *
 * Example:
 * ```typescript
 * import { chosenOrFirst } from "@telperion/js-utils/array";
 *
 * const workspaces = [{ id: "a" }, { id: "b" }];
 *
 * chosenOrFirst(workspaces, "b", workspace => workspace.id); // { id: "b" }
 * chosenOrFirst(workspaces, "z", workspace => workspace.id); // { id: "a" }
 * chosenOrFirst(workspaces, null, workspace => workspace.id); // { id: "a" }
 * chosenOrFirst([], "b", (workspace: { id: string }) => workspace.id); // null
 *
 * // Derived from a stored choice and a loaded list
 * readonly workspace = computed(() => chosenOrFirst(this.workspaces(), this.chosenId(), ({ id }) => id));
 * ```
 * * * *
 * @param items The items to pick from
 * @param chosen The key of the chosen item, `null` or `undefined` when nothing is chosen
 * @param key Reads an item's key, compared with `===`
 * @return The chosen item, else the first, else `null`
 */
export function chosenOrFirst<T, K>(items: readonly T[], chosen: K | null | undefined, key: (item: T) => K): T | null {
  return items.find(item => key(item) === chosen) ?? items[0] ?? null;
}
