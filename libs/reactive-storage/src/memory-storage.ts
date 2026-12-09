/**
 * An in-memory implementation of the Web Storage interface (`Storage`): what `localStorage` and
 * `sessionStorage` are, without persistence. Each instance holds its own items.
 *
 * {@link ReactiveWebLocalStorage} and {@link ReactiveWebSessionStorage} fall back to it where the
 * browser storage is missing (server-side rendering, Node) or blocked; pass it to
 * {@link ReactiveWebStorage} for tests.
 *
 * Example usage:
 * ```ts
 * import { MemoryStorage } from '@telperion/reactive-storage/memory-storage';
 * import { ReactiveWebStorage } from '@telperion/reactive-storage/reactive-web-storage';
 *
 * const storage = new ReactiveWebStorage(new MemoryStorage(), 'my-app');
 * ```
 */
export class MemoryStorage implements Storage {
  // Storage allows reading items as properties; this implementation keeps them in a Map only
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [name: string]: any;

  readonly #items = new Map<string, string>();

  /** The number of items */
  get length(): number {
    return this.#items.size;
  }

  /** The name of the item at `index`, in insertion order, or `null` */
  key(index: number): string | null {
    return [...this.#items.keys()][index] ?? null;
  }

  /** The value of the item, or `null` when there is none */
  getItem(key: string): string | null {
    return this.#items.get(String(key)) ?? null;
  }

  /** Saves the value as a string, like the browser storage does */
  setItem(key: string, value: string): void {
    this.#items.set(String(key), String(value));
  }

  /** Removes the item */
  removeItem(key: string): void {
    this.#items.delete(String(key));
  }

  /** Removes every item */
  clear(): void {
    this.#items.clear();
  }
}
