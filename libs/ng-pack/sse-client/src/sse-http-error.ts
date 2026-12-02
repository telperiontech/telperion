import { HttpErrorResponse, HttpHeaders } from "@angular/common/http";
import { SseResponseError } from "@telperion/sse";
import { catchError, defer, map, type Observable, of, switchMap } from "rxjs";

export { SseResponseError } from "@telperion/sse";

/**
 * A refused event stream connection as an `HttpErrorResponse`, so it can be handled like a failed `HttpClient`
 * request: `error.error` is the body, read as JSON, else as text, else `null`.
 *
 * Emits `null` for anything else (network errors, an OK response that is not an event stream, …). Reads a clone of
 * the response, so the body stays readable. `withApiServices()` judges refused connections (`ApiAuth.expired`)
 * with it.
 *
 * ```typescript
 * this.sseClient.start('@@/huddles/42/events').pipe(
 *   catchError((error: unknown) => sseHttpErrorResponse(error).pipe(
 *     switchMap(response => response?.status === 403 && response.error?.code === 'IdentityKeyInvalid'
 *       ? this.#renewIdentityKey()
 *       : throwError(() => error)),
 *   )),
 * );
 * ```
 *
 * @param error What an event stream failed with
 * @returns The refused response with its body, or `null`
 */
export function sseHttpErrorResponse(error: unknown): Observable<HttpErrorResponse | null> {
  return error instanceof SseResponseError && !error.response.ok
    ? defer(() => error.response.clone().text()).pipe(
      switchMap(text => defer(() => of<unknown>(JSON.parse(text))).pipe(catchError(() => of(text || null)))),
      catchError(() => of(null)),
      map(body => new HttpErrorResponse({
        error: body,
        headers: new HttpHeaders(Object.fromEntries(error.response.headers)),
        status: error.status,
        statusText: error.response.statusText,
        url: error.response.url || undefined,
      })),
    )
    : of(null);
}
