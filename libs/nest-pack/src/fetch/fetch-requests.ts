import type { FetchRequest } from './fetch-request';

/**
 * Reads web `Request`s into {@link FetchRequest}s. Internal to `fetch`.
 */
export class FetchRequests {
  /** Body parsers by media type; any other body stays text */
  private static readonly parsers: Partial<Record<string, (text: string) => unknown>> = {
    'application/json': text => JSON.parse(text),
    'application/x-www-form-urlencoded': text => FetchRequests.entries(new URLSearchParams(text)),
  };

  /** Reads `request`, its body included */
  static read(request: Request): Promise<FetchRequest> {
    const url = new URL(request.url);

    return request.text().then(text => ({
      raw: request,
      method: request.method,
      url: `${url.pathname}${url.search}`,
      path: url.pathname,
      hostname: url.hostname,
      headers: Object.fromEntries(request.headers),
      query: FetchRequests.entries(url.searchParams),
      params: {},
      body: text ? FetchRequests.parser(request.headers.get('content-type'))(text) : undefined,
    }));
  }

  /** The parser of a `Content-Type`, text for unknown and missing ones */
  private static parser(contentType: string | null): (text: string) => unknown {
    return FetchRequests.parsers[(contentType ?? '').split(';')[0].trim().toLowerCase()] ?? (text => text);
  }

  /** Search params as an object: one value as a string, a repeated name as an array */
  private static entries(params: URLSearchParams): Record<string, string | string[]> {
    return Object.fromEntries(
      [...new Set(params.keys())].map(name => [name, params.getAll(name)] as const).map(([name, [first, ...rest]]) => [name, rest.length ? [first, ...rest] : first]),
    );
  }
}
