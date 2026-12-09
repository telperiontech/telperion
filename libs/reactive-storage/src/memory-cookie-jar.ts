/**
 * What {@link ReactiveCookieStorage} reads and writes cookies through: `document`, or anything with
 * the same `cookie` accessor.
 */
export interface CookieJar {
  /** `name=value` pairs joined with `; ` when read; one `name=value; attributes` cookie when written */
  cookie: string;
}

/**
 * An in-memory {@link CookieJar} with the semantics of `document.cookie` that matter to
 * {@link ReactiveCookieStorage}: writing `name=value; …` sets a cookie, and a `max-age` of zero or
 * less, or an `expires` in the past, removes it. Other attributes are ignored.
 *
 * {@link ReactiveCookieStorage} falls back to it where there is no `document` (server-side
 * rendering, Node).
 */
export class MemoryCookieJar implements CookieJar {
  readonly #cookies = new Map<string, string>();

  get cookie(): string {
    return [...this.#cookies].map(([name, value]) => `${name}=${value}`).join('; ');
  }

  set cookie(written: string) {
    const [pair, ...attributes] = written.split(';').map(part => part.trim());
    const separator = pair.indexOf('=');
    const name = separator === -1 ? pair : pair.slice(0, separator);
    const value = separator === -1 ? '' : pair.slice(separator + 1);
    const expired = attributes.some(MemoryCookieJar.#expires);

    this.#cookies.set(name, value);

    if (expired) this.#cookies.delete(name);
  }

  /** Whether an attribute removes the cookie: `max-age` ≤ 0, or `expires` not in the future */
  static #expires(attribute: string): boolean {
    const [name, value = ''] = attribute.split('=');
    const key = name.trim().toLowerCase();

    return (key === 'max-age' && Number(value) <= 0) || (key === 'expires' && Date.parse(value) <= Date.now());
  }
}
