/**
 * `stream` on fetch runtimes without Node built-ins, see {@link FetchBundling}. Nest checks bodies with
 * `instanceof Stream`, which never matches here; streamed replies throw.
 */
const unavailable = (): never => {
  throw new Error('Node streams are not available on this runtime');
};

/** No value is one: Nest's stream checks never match */
export class Stream {}

/** No value is one; `from` throws, as streamed replies are not supported */
export class Readable extends Stream {
  static from = unavailable;
  static isDisturbed = (): boolean => false;
}

/** Nest's `@Sse()` streams extend it; they are not supported */
export class Transform extends Stream {}

/** Nest waits for streamed replies to finish; there are none */
export const finished = (): void => undefined;
