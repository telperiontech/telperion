import { HttpErrorResponse, type HttpEvent, HttpEventType, HttpHeaderResponse, HttpHeaders, type HttpRequest, HttpResponse } from '@angular/common/http';
import { linkedAbortController } from '@telperion/js-utils/abort-signal';
import { fromAbortable } from '@telperion/rx-utils/from-abortable';
import { fromEvent, type Observable, takeUntil, timer } from 'rxjs';

import type { ApiFetch } from './api-options';

type ResponseType = HttpRequest<unknown>['responseType'];

/** What is known of a response besides its body */
type ResponseMeta = Pick<HttpHeaderResponse, 'headers' | 'status' | 'statusText'> & { readonly url: string };

/** Angular's `FetchBackend` cannot be given a `fetch`, so this sends a request of `HttpClient` with one */
export abstract class FetchRequest {
  /** What a server may put in front of JSON against its use as a script; `HttpClient` leaves it out too */
  static readonly #XSSI_PREFIX = /^\)\]\}',?\n/;

  /** Reads the bytes of a successful response */
  static readonly #READERS: Readonly<Record<ResponseType, (bytes: Uint8Array<ArrayBuffer>, contentType: string) => unknown>> = {
    arraybuffer: bytes => bytes.buffer,
    blob: (bytes, type) => new Blob([bytes], { type }),
    // An empty answer is no JSON
    json: bytes => FetchRequest.#json(new TextDecoder().decode(bytes) || 'null'),
    text: bytes => new TextDecoder().decode(bytes),
  };

  /**
   * What sends a request with `fetch`, and gives the events and errors `HttpClient` expects of a backend. Unsubscribing
   * aborts the request. `fetch` reports no progress of an upload.
   */
  static with(fetch: ApiFetch): (request: HttpRequest<unknown>) => Observable<HttpEvent<unknown>> {
    return request => fromAbortable(signal => FetchRequest.#events(fetch, request, signal));
  }

  static async *#events(fetch: ApiFetch, request: HttpRequest<unknown>, signal: AbortSignal): AsyncGenerator<HttpEvent<unknown>, void, undefined> {
    const url = request.urlWithParams;

    yield { type: HttpEventType.Sent };

    // In a `then`, so that a `fetch` that throws at once fails the same way
    const response = await Promise.resolve()
      .then(() => fetch(url, FetchRequest.#init(request, signal)))
      .catch((error: unknown) => Promise.reject(new HttpErrorResponse({ error, url, status: 0, statusText: 'Unknown Error' })));
    const meta: ResponseMeta = {
      // Entries, as `HttpHeaders` does not know the `Headers` of another window
      headers: new HttpHeaders(Object.fromEntries(response.headers)),
      status: response.status,
      statusText: response.statusText,
      url: response.url || url,
    };
    const progress = request.reportProgress ? [new HttpHeaderResponse(meta)] : [];

    yield* progress;

    const bytes = yield* FetchRequest.#download(response, request, meta);

    yield FetchRequest.#response(request.responseType, bytes, meta);
  }

  /** The bytes of the body, with a progress event for each piece when the request asks for them */
  static async *#download({ body }: Response, { reportProgress }: HttpRequest<unknown>, meta: ResponseMeta): AsyncGenerator<HttpEvent<unknown>, Uint8Array<ArrayBuffer>, undefined> {
    const reader = body?.getReader();
    const total = Number(meta.headers.get('content-length')) || undefined;
    const pieces: Uint8Array[] = [];
    let loaded = 0;

    try {
      for (let piece = await reader?.read(); piece?.value; piece = await reader?.read()) {
        pieces.push(piece.value);
        loaded += piece.value.length;
        yield* reportProgress ? [{ type: HttpEventType.DownloadProgress, loaded, total } as const] : [];
      }
    } catch (error) {
      throw new HttpErrorResponse({ ...meta, error });
    }

    return FetchRequest.#joined(pieces, loaded);
  }

  /** The response, or the error `HttpClient` gives for a refused request and for JSON that is none */
  static #response(responseType: ResponseType, bytes: Uint8Array<ArrayBuffer>, meta: ResponseMeta): HttpResponse<unknown> {
    if (meta.status < 200 || meta.status >= 300) {
      throw new HttpErrorResponse({ ...meta, error: FetchRequest.#refusal(responseType, bytes, meta) });
    }

    try {
      return new HttpResponse({ ...meta, body: FetchRequest.#READERS[responseType](bytes, meta.headers.get('content-type') ?? '') });
    } catch (error) {
      throw new HttpErrorResponse({ ...meta, error });
    }
  }

  /** The body of a refused request: as asked for, or as text when it is no JSON */
  static #refusal(responseType: ResponseType, bytes: Uint8Array<ArrayBuffer>, meta: ResponseMeta): unknown {
    try {
      return FetchRequest.#READERS[responseType](bytes, meta.headers.get('content-type') ?? '');
    } catch {
      return FetchRequest.#READERS.text(bytes, '');
    }
  }

  static #init(request: HttpRequest<unknown>, signal: AbortSignal): RequestInit {
    const { method, keepalive, cache, priority, mode, redirect, referrer, referrerPolicy, integrity, timeout } = request;
    const contentType = request.detectContentTypeHeader();
    const headers = new Headers({ Accept: 'application/json, text/plain, */*', ...(contentType === null ? {} : { 'Content-Type': contentType }) });

    request.headers.keys().forEach(name => headers.set(name, (request.headers.getAll(name) ?? []).join(',')));

    return {
      method,
      headers,
      body: request.serializeBody() as BodyInit | null,
      signal: timeout ? FetchRequest.#limited(signal, timeout) : signal,
      credentials: request.withCredentials ? 'include' : request.credentials,
      keepalive,
      cache,
      priority,
      mode,
      redirect,
      referrer,
      referrerPolicy,
      integrity,
    };
  }

  /** A signal that also aborts after a time. `signal` aborts when the request is over, which ends the timer */
  static #limited(signal: AbortSignal, timeout: number): AbortSignal {
    const controller = linkedAbortController(signal);

    timer(timeout).pipe(takeUntil(fromEvent(signal, 'abort')))
      .subscribe(() => controller.abort(new DOMException('signal timed out', 'TimeoutError')));

    return controller.signal;
  }

  static #json(text: string): unknown {
    return JSON.parse(text.replace(FetchRequest.#XSSI_PREFIX, ''));
  }

  static #joined(pieces: readonly Uint8Array[], length: number): Uint8Array<ArrayBuffer> {
    const bytes = new Uint8Array(length);

    pieces.reduce((offset, piece) => (bytes.set(piece, offset), offset + piece.length), 0);

    return bytes;
  }
}
