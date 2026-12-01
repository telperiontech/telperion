/**
 * Copies the bytes a view covers into a new, standalone `ArrayBuffer`
 *
 * A typed array can be a window into a larger or shared buffer, and `view.buffer` then holds more than the view.
 * The copy holds exactly the view's bytes, which is what Web Crypto, transfers and `BufferSource` typings expect.
 *
 * #### Example
 * ```typescript
 * import { toArrayBuffer } from "@telperion/js-utils/bytes";
 *
 * const view = new Uint8Array([1, 2, 3, 4]).subarray(1, 3);
 * toArrayBuffer(view); // ArrayBuffer with the bytes [2, 3]
 * await crypto.subtle.digest('SHA-256', toArrayBuffer(view));
 * ```
 *
 * @param view - Typed array or `DataView`
 * @returns A new `ArrayBuffer` with a copy of the view's bytes
 */
export function toArrayBuffer(view: ArrayBufferView): ArrayBuffer {
  return new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice().buffer;
}
