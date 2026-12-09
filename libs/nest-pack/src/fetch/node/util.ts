/**
 * `util` on fetch runtimes without Node built-ins: the type checks Nest calls, and `inspect` for its log messages.
 * See {@link FetchBundling}.
 */
export const types = {
  isPromise: (value: unknown): value is Promise<unknown> => value instanceof Promise,
  isAnyArrayBuffer: (value: unknown): value is ArrayBuffer | SharedArrayBuffer =>
    value instanceof ArrayBuffer || (typeof SharedArrayBuffer === 'function' && value instanceof SharedArrayBuffer),
  isUint8Array: (value: unknown): value is Uint8Array => value instanceof Uint8Array,
  isTypedArray: (value: unknown): boolean => ArrayBuffer.isView(value) && !(value instanceof DataView),
};

/** A readable text of any value, for log messages */
export const inspect = (value: unknown): string => {
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
};
