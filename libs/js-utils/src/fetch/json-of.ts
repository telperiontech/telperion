import { ResponseError } from './response-error';

/**
 * Options of {@link jsonOf}
 */
export interface JsonOfOptions {
  /**
   * The only status to accept, e.g. `201`, or `409` in a test of a conflict
   *
   * @default any status from 200 to 299
   */
  readonly status?: number;
}

/**
 * A body as it was read: its value, and the parser's error when it is not JSON
 */
interface ReadBody {
  readonly value: unknown;
  readonly cause?: unknown;
}

function readBody(text: string): ReadBody {
  try {
    return { value: text === '' ? null : JSON.parse(text) };
  } catch (cause) {
    return { value: text, cause };
  }
}

/**
 * #### JSON Of
 *
 * The JSON of a `fetch` answer, or a {@link ResponseError} when the answer is not the expected one. `fetch` itself
 * rejects only when no answer came: a 404 or a 500 looks like a success until someone checks it.
 *
 * - Waits for the answer when it gets a promise, so it wraps the call.
 * - Accepts any 2xx, or only the given `status`.
 * - An empty body (e.g. 204) is `null`.
 * - The error holds the `status`, the `url` and the `body`, so a caller can read what the server said.
 * - When the request itself fails, the error of `fetch` passes as it is.
 *
 * The type is a promise of yours, the value is not checked against it.
 *
 * #### Example
 * ```typescript
 * import { jsonOf, ResponseError } from "@telperion/js-utils/fetch";
 *
 * const project = await jsonOf<Project>(fetch('https://api.example.com/projects/1'));
 *
 * // Only this status, e.g. in a test
 * const problem = await jsonOf<Problem>(fetch(url, { method: 'POST', body }), { status: 409 });
 *
 * // What the server said
 * await jsonOf(fetch(url)).catch(catchInstance(ResponseError, ({ status, body }) => console.warn(status, body)));
 * ```
 *
 * @param response - An answer whose body was not read yet, or the promise of one
 * @param options - The status to accept
 * @returns The parsed body
 * @throws ResponseError for another status, or a body that is not JSON
 */
export async function jsonOf<T = unknown>(response: Response | PromiseLike<Response>, { status }: JsonOfOptions = {}): Promise<T> {
  const answer = await response;
  const { value, cause } = readBody(await answer.text());
  const expected = status === undefined ? answer.ok : answer.status === status;

  if (!expected || cause !== undefined) {
    // An unexpected status is the whole story: that its body is no JSON (an HTML error page) is not
    throw new ResponseError(answer, value, expected ? { cause } : undefined);
  }

  return value as T;
}
