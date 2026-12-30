/** Finding an item of a list by the first letters of its label, as lists and menus of the platform do. */
export class TypeAhead {
  /** How long typed characters stay in the query, in milliseconds. */
  static readonly TIMEOUT = 500;

  /**
   * The item a `query` lands on: the next one, from the `active` one on and wrapping around, whose
   * label starts with the query. Typing one character again and again cycles through the items that
   * start with it.
   */
  static match<T>(items: readonly T[], active: T | null, query: string, labelOf: (item: T) => string): T | undefined {
    const lower = query.toLowerCase();
    const repeated = [...lower].every(char => char === lower[0]);
    const index = active === null ? -1 : items.indexOf(active);
    const start = repeated ? index + 1 : Math.max(index, 0);
    const ordered = [...items.slice(start), ...items.slice(0, start)];
    const startsWith = (text: string) => (item: T) => labelOf(item).toLowerCase().startsWith(text);

    return ordered.find(startsWith(lower)) ?? (repeated ? ordered.find(startsWith(lower[0]!)) : undefined);
  }
}
