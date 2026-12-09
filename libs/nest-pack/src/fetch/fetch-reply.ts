import { OpenPromise } from '@telperion/js-utils/open-promise';

/** A reply body as a `Response` body, and the content type it implies */
interface EncodedBody {
  payload: BodyInit | null;
  contentType?: string;
}

/**
 * The response object a {@link FetchHttpAdapter} gives Nest: the status and headers Nest writes until it sends the
 * reply, then the web `Response` the runtime answers with.
 */
export class FetchReply {
  /** Statuses whose responses have no body (a `Response` with one throws) */
  private static readonly nullBodyStatuses: ReadonlySet<number> = new Set([101, 103, 204, 205, 304]);

  private static readonly noBody: EncodedBody = { payload: null };

  status = 200;

  readonly headers = new Headers();

  readonly #response = new OpenPromise<Response>();

  /** The web response, once Nest sends the reply */
  readonly response: Promise<Response> = this.#response;

  /** Whether the reply was sent (Nest's `isHeadersSent`) */
  get sent(): boolean {
    return this.#response.finished;
  }

  /** Lifts a reply body (nothing, text, or anything else as JSON) into a `Response` body */
  private static encode(body: unknown): EncodedBody {
    return body === undefined || body === null
      ? FetchReply.noBody
      : typeof body === 'string'
        ? { payload: body }
        : { payload: JSON.stringify(body), contentType: 'application/json; charset=utf-8' };
  }

  /**
   * Sends the reply with the current status and headers. The body is JSON unless it is text or nothing; a status
   * without a body drops it. A `Content-Type` set before wins.
   */
  send(body: unknown): void {
    const { payload, contentType } = FetchReply.nullBodyStatuses.has(this.status) ? FetchReply.noBody : FetchReply.encode(body);

    [contentType]
      .filter((type): type is string => type !== undefined && !this.headers.has('content-type'))
      .forEach(type => this.headers.set('content-type', type));
    this.#response.resolve(new Response(payload, { status: this.status, headers: this.headers }));
  }
}
