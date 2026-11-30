/**
 * The server answered an event stream request with something other than an event stream: a status that is not
 * OK, or another content type. By default the client does not reconnect after it, as `EventSource` does not.
 */
export class SseResponseError extends Error {
  override readonly name = 'SseResponseError';

  /**
   * The response's status code
   */
  readonly status: number;

  constructor(readonly response: Response) {
    super(
      response.ok
        ? `Expected an event stream, got ${response.headers.get('content-type') ?? 'no content type'}`
        : `Event stream request failed with ${response.status}`,
    );
    this.status = response.status;
  }
}
