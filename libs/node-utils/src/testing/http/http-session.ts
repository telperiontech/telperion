/**
 * A cookie a `Set-Cookie` header sets, or clears when `value` is `null`
 */
interface CookieUpdate {
  name: string;
  value: string | null;
}

/**
 * `fetch` with a cookie jar per host and no automatic redirects, for end-to-end tests of HTTP flows:
 * a test can follow redirects (e.g. the hops of an OAuth login) one by one and look at each response.
 *
 * - Cookies are kept per host, port included, and sent back to that host. `Path`, `Domain`, `Secure`,
 *   `HttpOnly` and `SameSite` are ignored.
 * - A cookie is removed when a response sets it empty, with `Max-Age` 0 or less, or with an `Expires` in the past.
 * - Redirects are not followed (`redirect: 'manual'`): read `Location` and request it yourself.
 *
 * Uses the global `fetch`, `Headers` and `Response` (Node.js 20 or later, or a browser-like runtime).
 *
 * ```typescript
 * import { HttpSession } from '@telperion/node-utils/testing/http';
 *
 * const http = new HttpSession();
 * const login = await http.postJson(`${idp}/login`, { email, password });
 * const callback = await http.request(login.headers.get('location')!);
 *
 * expect(callback.status).toBe(302);
 * expect(http.hasCookie(app, 'session')).toBe(true);
 * ```
 */
export class HttpSession {
  /**
   * Cookies by host, then by name
   */
  readonly #jars = new Map<string, ReadonlyMap<string, string>>();

  /**
   * Sends a request with the cookies stored for its host, and stores the cookies the response sets.
   * A `cookie` header in `init` is replaced.
   *
   * @param url Absolute URL
   * @param init Options of `fetch`; `redirect` is always `'manual'`
   */
  request(url: string | URL, init: RequestInit = {}): Promise<Response> {
    const host = new URL(url).host;
    const cookie = [...this.#jar(host)].map(([name, value]) => `${name}=${value}`).join('; ');
    const headers = { ...Object.fromEntries(new Headers(init.headers)), ...(cookie ? { cookie } : {}) };

    return fetch(url, { ...init, headers, redirect: 'manual' }).then(response => {
      this.#jars.set(host, response.headers.getSetCookie().flatMap(HttpSession.#parse).reduce(HttpSession.#apply, this.#jar(host)));

      return response;
    });
  }

  /**
   * POSTs a JSON body
   *
   * @param url Absolute URL
   * @param body Value to send as JSON
   * @param headers Additional headers
   */
  postJson(url: string | URL, body: unknown, headers: Record<string, string> = {}): Promise<Response> {
    return this.request(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  }

  /**
   * The value of a cookie stored for the host of the URL
   */
  cookie(url: string | URL, name: string): string | undefined {
    return this.#jar(new URL(url).host).get(name);
  }

  /**
   * Whether a cookie is stored for the host of the URL
   */
  hasCookie(url: string | URL, name: string): boolean {
    return this.#jar(new URL(url).host).has(name);
  }

  #jar(host: string): ReadonlyMap<string, string> {
    return this.#jars.get(host) ?? new Map<string, string>();
  }

  /**
   * The jar after a cookie update
   */
  static #apply(jar: ReadonlyMap<string, string>, { name, value }: CookieUpdate): ReadonlyMap<string, string> {
    return value === null ? new Map([...jar].filter(([stored]) => stored !== name)) : new Map(jar).set(name, value);
  }

  /**
   * Reads a `Set-Cookie` header: the name, and the value unless the header clears the cookie.
   * Gives nothing for headers without a `name=` pair, which browsers ignore too.
   */
  static #parse(header: string): CookieUpdate[] {
    const [pair = '', ...attributes] = header.split(';').map(part => part.trim());
    const separator = pair.indexOf('=');
    const value = pair.slice(separator + 1);
    const options = new Map(attributes.map(attribute => [attribute.split('=')[0].toLowerCase(), attribute.slice(attribute.indexOf('=') + 1)]));
    const maxAge = options.get('max-age');
    const expires = options.get('expires');
    const cleared = !value || (maxAge !== undefined ? Number(maxAge) <= 0 : expires !== undefined && Date.parse(expires) <= Date.now());

    return separator > 0 ? [{ name: pair.slice(0, separator), value: cleared ? null : value }] : [];
  }
}
