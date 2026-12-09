/**
 * Saves a `Blob` as a file download, under `fileName`.
 *
 * Use it for a file the page received itself, e.g. one fetched with a bearer token through `fetch` or Angular's
 * `HttpClient` (`responseType: 'blob'`), where a plain link cannot send the token.
 *
 * Opens an object URL for the blob, clicks an `<a download>` that points to it (the anchor is never added to
 * the document) and revokes the URL on the next task, once the browser has started the download.
 *
 * ```ts
 * import { downloadBlob } from '@telperion/dom-utils/file/download-blob';
 *
 * const response = await fetch('/api/meetings/42.ics', { headers: { Authorization: `Bearer ${token}` } });
 *
 * downloadBlob(await response.blob(), 'weekly-sync.ics');
 * ```
 *
 * @param blob The file's content; its `type` becomes the download's media type
 * @param fileName The name to save the file under; browsers may change characters a file system does not allow
 */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);

  Object.assign(document.createElement('a'), { href: url, download: fileName }).click();
  setTimeout(() => URL.revokeObjectURL(url));
}
