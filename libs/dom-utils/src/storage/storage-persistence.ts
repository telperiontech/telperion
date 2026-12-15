/**
 * Asks the browser to keep the origin's storage under storage pressure, with `navigator.storage.persist()`.
 *
 * - Without it, storage is "best-effort": the browser may clear IndexedDB, the Cache API and OPFS of the origin
 *   when the disk runs low, without asking the user.
 * - Browsers decide by their own rules (site engagement, an installed app, a bookmark, granted notifications)
 *   or ask the user; Firefox shows a prompt. Resolves with `true` when storage is persistent afterwards.
 * - Resolves with `null` where the API is unavailable. `persist()` exists only in windows: in workers and
 *   Service Workers it resolves with `null`, so call it from a page and read the result with {@link storagePersisted}.
 *
 * ```ts
 * import { persistStorage } from '@telperion/dom-utils/storage/storage-persistence';
 *
 * const persistent = await persistStorage(); // true, false or null
 * ```
 *
 * @returns Whether the origin's storage is persistent now, or `null` where the API is unavailable
 */
export async function persistStorage(): Promise<boolean | null> {
  return (await globalThis.navigator?.storage?.persist?.()) ?? null;
}

/**
 * Reads whether the browser keeps the origin's storage under storage pressure, with `navigator.storage.persisted()`.
 *
 * - Never prompts the user; ask with {@link persistStorage}.
 * - Works in windows, workers and Service Workers.
 * - Resolves with `null` where the API is unavailable.
 *
 * ```ts
 * import { storagePersisted } from '@telperion/dom-utils/storage/storage-persistence';
 *
 * if ((await storagePersisted()) === false) showPersistHint();
 * ```
 *
 * @returns Whether the origin's storage is persistent, or `null` where the API is unavailable
 */
export async function storagePersisted(): Promise<boolean | null> {
  return (await globalThis.navigator?.storage?.persisted?.()) ?? null;
}
