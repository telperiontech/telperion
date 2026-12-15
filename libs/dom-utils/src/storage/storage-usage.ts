/**
 * How much of its storage quota the origin uses, from {@link storageUsage}
 */
export interface StorageUsage {
  /**
   * Bytes the origin stores, across IndexedDB, the Cache API, OPFS and the other storage APIs
   */
  usage: number;

  /**
   * Bytes the browser lets the origin store. Browsers round it and may change it, e.g. with free disk space.
   */
  quota: number;

  /**
   * Bytes left before the quota is reached: `quota - usage`, never below `0`
   */
  free: number;

  /**
   * The share of the quota in use, from `0` to `100`
   */
  percent: number;
}

/**
 * Reads how much of its storage quota the origin uses, with `navigator.storage.estimate()`.
 *
 * - Works in windows, workers and Service Workers: it reads `globalThis.navigator`, not `window`.
 * - Resolves with `null` where the Storage API is unavailable (Node, an insecure context, an old engine),
 *   so callers decide what that means instead of catching an error.
 * - A missing `usage` or `quota` in the browser's answer counts as `0`.
 *
 * Browsers round both numbers and may pad `usage` (e.g. for opaque responses in the Cache API), so treat them as an estimate.
 *
 * ```ts
 * import { storageUsage } from '@telperion/dom-utils/storage/storage-usage';
 *
 * const usage = await storageUsage();
 *
 * if (usage && usage.percent > 80) {
 *   await evictOldestChunks(usage.usage - usage.quota * 0.6);
 * }
 * ```
 *
 * @returns The usage and quota of the origin, or `null` where the Storage API is unavailable
 */
export async function storageUsage(): Promise<StorageUsage | null> {
  const estimate = await globalThis.navigator?.storage?.estimate?.();

  return estimate ? toStorageUsage(estimate) : null;
}

/**
 * Completes an estimate with the free bytes and the percentage in use
 */
function toStorageUsage({ usage = 0, quota = 0 }: StorageEstimate): StorageUsage {
  return {
    usage,
    quota,
    free: Math.max(0, quota - usage),
    // A zero quota counts as full when anything is stored, and as empty otherwise
    percent: Math.min(100, (usage / Math.max(quota, 1)) * 100),
  };
}
