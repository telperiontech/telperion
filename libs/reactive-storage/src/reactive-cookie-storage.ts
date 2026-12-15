import { NEVER, Observable, Subject, defer, distinctUntilChanged, fromEvent, interval, map, merge, mergeMap, pairwise, startWith } from 'rxjs';
import { makeAsyncIterator } from '@telperion/rx-utils/to-async-iteratable';

import { ReactiveStorage, ReactiveStorageChangeEvent } from './reactive-storage';
import { jsonParse } from './json-parse';
import { type CookieJar, MemoryCookieJar } from './memory-cookie-jar';

/**
 * Attributes written with every cookie of a {@link ReactiveCookieStorage}. Unset attributes are
 * left out of the cookie, so the browser applies its own defaults.
 */
export interface ReactiveCookieStorageOptions {
  /** URL path the cookie is sent for, e.g. `'/'` for the whole site. Unset: the path of the current page */
  path?: string;
  /** Domain the cookie is sent to, e.g. `'example.com'` to include subdomains. Unset: the current host only */
  domain?: string;
  /** Lifetime in seconds. With neither `maxAge` nor `expires`, it is a session cookie */
  maxAge?: number;
  /** Absolute expiry date. With neither `maxAge` nor `expires`, it is a session cookie */
  expires?: Date;
  /** Send the cookie over HTTPS only */
  secure?: boolean;
  /** Cross-site sending policy. Unset: the browser default, `lax` in current browsers */
  sameSite?: 'strict' | 'lax' | 'none';
}

/**
 * Reactive storage on `document.cookie`: for small values the server should see too, or that must expire.
 *
 * Each store is one cookie named `<appName>_<storeName>`, holding the store as URI-encoded JSON.
 * Characters a cookie name cannot hold are percent-encoded in both parts (`user.settings` stays,
 * `user settings` becomes `user%20settings`). Every cookie is written with the attributes given in `options`.
 *
 * - A cookie is limited to 4000 bytes; a larger write is rejected with an error.
 * - Every change of the app's cookies is observed, whoever made it: another instance, another tab
 *   or frame, plain `document.cookie`, or the server with a `Set-Cookie` header. Where the browser
 *   has the Cookie Store API (`cookieStore`, secure contexts only) its `change` event reports them;
 *   elsewhere `document.cookie` is read again every second.
 * - A cookie that expires is not reported by the Cookie Store API: it is noticed with the next change.
 * - Call `destroy()` when the instance is no longer used: it stops the listener or the timer.
 * - `httpOnly` cookies set by the server cannot be read or written from JavaScript.
 * - Where there is no `document` (server-side rendering, Node), cookies live in a {@link MemoryCookieJar}
 *   for the life of the instance.
 *
 * Example usage:
 * ```ts
 * import { ReactiveCookieStorage } from '@telperion/reactive-storage/reactive-cookie-storage';
 *
 * const storage = new ReactiveCookieStorage('my-app', { path: '/', maxAge: 60 * 60 * 24, sameSite: 'strict' });
 *
 * await storage.set('consent', 'analytics', true); // cookie my-app_consent, valid for a day
 * ```
 *
 * @template S - Store name type: a union of string literals restricts the store names you can use
 */
export class ReactiveCookieStorage<S extends string = string> extends ReactiveStorage<S> {
  static readonly #MAX_COOKIE_SIZE = 4000; // Conservative 4KB limit
  /** How often `document.cookie` is read again where the browser reports no cookie changes, in milliseconds */
  static readonly #POLL_INTERVAL = 1000;
  /** Per jar, a signal for each write made through the instances of this context: they hear of it at once */
  static readonly #written = new WeakMap<CookieJar, Subject<void>>();

  /** Signals each write made to `jar` through the instances of this context */
  static #writtenTo(jar: CookieJar): Subject<void> {
    const written = ReactiveCookieStorage.#written.get(jar) ?? new Subject<void>();

    ReactiveCookieStorage.#written.set(jar, written);

    return written;
  }

  /**
   * Signals that the browser's cookies may have been changed by someone else (another tab, the
   * server, other code): the Cookie Store API's `change` event where the browser has it, a timer
   * where there is only `document.cookie`, and nothing for an in-memory jar, which nobody else writes to.
   */
  static #changedElsewhere(): Observable<unknown> {
    const { cookieStore, document } = globalThis as { cookieStore?: EventTarget; document?: object };
    // In order of preference; a source the context lacks is `undefined`
    const sources: (Observable<unknown> | undefined)[] = [
      cookieStore && fromEvent(cookieStore, 'change'),
      document && interval(ReactiveCookieStorage.#POLL_INTERVAL),
    ];

    return sources.find((source) => source !== undefined) ?? NEVER;
  }

  /** A cookie's JSON text as its value; `undefined` for a missing cookie or text that is not JSON */
  static #parse(value: string | undefined): any {
    return jsonParse(value ?? '');
  }

  /** `document`, or an in-memory jar where there is none (server-side rendering, Node) */
  readonly #jar: CookieJar = (globalThis as { document?: CookieJar }).document ?? new MemoryCookieJar();

  /**
   * Every change of one of the app's cookies, whoever made it: each signal that cookies may have
   * changed leads to reading them again, and the cookies that differ from the last reading are reported.
   */
  readonly #changes$ = defer(() => merge(
    ReactiveCookieStorage.#writtenTo(this.#jar),
    ReactiveCookieStorage.#changedElsewhere(),
  ).pipe(
    map(() => this.#jar.cookie),
    startWith(this.#jar.cookie),
    distinctUntilChanged(),
    map((cookie) => this.#getAppCookies(cookie)),
    pairwise(),
    mergeMap(([before, after]) => Object.keys({ ...before, ...after })
      .filter((storeName) => before[storeName] !== after[storeName])
      .map((storeName): ReactiveStorageChangeEvent<S> => ({ storeName: storeName as S, value: ReactiveCookieStorage.#parse(after[storeName]) }))),
  ));

  /**
   * @param appName - Prefix of this app's cookie names: each store is saved as `<appName>_<storeName>`. Defaults to `'app'`
   * @param options - Attributes written with every cookie
   */
  constructor(
    public readonly appName: string = 'app',
    private readonly options: ReactiveCookieStorageOptions = {},
  ) {
    super();
  }

  protected async [ReactiveStorage.Props.GET_ALL](): Promise<any> {
    const cookies = this.#getAppCookies(this.#jar.cookie);

    return Object.fromEntries(
      Object.entries(cookies).map(([storeName, value]) => [storeName, ReactiveCookieStorage.#parse(value)])
    );
  }

  protected async [ReactiveStorage.Props.GET](storeName: S): Promise<unknown> {
    return ReactiveCookieStorage.#parse(this.#getAppCookies(this.#jar.cookie)[storeName]);
  }

  protected get [ReactiveStorage.Props.LOCK]() {
    return `cookie/${this.appName}`;
  }

  // Prefer an Observable's own async iterator (rxjs 8, or `@telperion/rx-utils/static/async-iterator`)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  protected [ReactiveStorage.Props.CHANGES]: AsyncGenerator<ReactiveStorageChangeEvent<S>> = (this.#changes$ as any)[Symbol.asyncIterator]?.() ?? makeAsyncIterator(this.#changes$);

  protected async [ReactiveStorage.Props.SET](storeName: S, value: unknown): Promise<void> {
    const serialized = JSON.stringify(value);
    const cookieName = this.#getCookieName(storeName);

    // Validate size before setting
    const cookieString = `${cookieName}=${encodeURIComponent(serialized)}`;
    this.#validateSize(cookieString);

    this.#setCookie(cookieName, serialized); // Uses instance options
  }

  protected async [ReactiveStorage.Props.REMOVE](storeName: S): Promise<void> {
    const cookieName = this.#getCookieName(storeName);

    // Delete cookie by setting max-age to 0
    this.#setCookie(cookieName, '', { maxAge: 0 });
  }

  /**
   * Cookie-name-safe form of an app or store name that decodes back to it: URI encoding, plus
   * `(` and `)`, which it leaves but cookie names forbid. Letters, digits, `_` and `-` stay as they are.
   */
  static #encodeName(name: string): string {
    return encodeURIComponent(name).replace(/[()]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  }

  /** `<appName>_<storeName>`, each part encoded with {@link ReactiveCookieStorage.#encodeName} */
  #getCookieName(storeName: S): string {
    return `${this.#cookiePrefix}${ReactiveCookieStorage.#encodeName(storeName)}`;
  }

  get #cookiePrefix(): string {
    return `${ReactiveCookieStorage.#encodeName(this.appName)}_`;
  }

  /**
   * Parse a document.cookie string into key-value object.
   * Handles decoding of cookie values.
   */
  static #parseCookies(cookie: string): Record<string, string> {
    return Object.fromEntries(
      cookie
        .split('; ')
        .filter(Boolean)
        .map((cookie) => {
          const separatorIndex = cookie.indexOf('=');
          if (separatorIndex === -1) {
            return [cookie, ''];
          }
          const name = cookie.slice(0, separatorIndex);
          const value = cookie.slice(separatorIndex + 1);
          try {
            return [name, decodeURIComponent(value)];
          } catch {
            return [name, value]; // Return raw value if decode fails
          }
        })
    );
  }

  /**
   * The cookies of a document.cookie string that belong to this app (matching appName prefix).
   * Returns object with storeName -> JSON text.
   */
  #getAppCookies(cookie: string): Record<string, string> {
    const allCookies = ReactiveCookieStorage.#parseCookies(cookie);
    const prefix = this.#cookiePrefix;
    const appCookies: Record<string, string> = {};

    for (const [cookieName, value] of Object.entries(allCookies)) {
      if (cookieName.startsWith(prefix) && cookieName.length > prefix.length) {
        const encoded = cookieName.slice(prefix.length);
        let storeName: string;

        try {
          storeName = decodeURIComponent(encoded);
        } catch {
          storeName = encoded; // Not written by this library
        }

        appCookies[storeName] = value;
      }
    }

    return appCookies;
  }

  /**
   * Build and set a cookie with the instance's configured options.
   * Pass options parameter to override specific settings (e.g., maxAge: 0 to delete).
   */
  #setCookie(name: string, value: string, overrides: Partial<ReactiveCookieStorageOptions> = {}): void {
    const opts = { ...this.options, ...overrides };
    let cookie = `${name}=${encodeURIComponent(value)}`;

    if (opts.path !== undefined) cookie += `; path=${opts.path}`;
    if (opts.domain) cookie += `; domain=${opts.domain}`;
    if (opts.maxAge !== undefined) cookie += `; max-age=${opts.maxAge}`;
    if (opts.expires) cookie += `; expires=${opts.expires.toUTCString()}`;
    if (opts.secure) cookie += '; secure';
    if (opts.sameSite) cookie += `; samesite=${opts.sameSite}`;

    this.#jar.cookie = cookie;
    ReactiveCookieStorage.#writtenTo(this.#jar).next();
  }

  /**
   * Validate that a cookie string doesn't exceed size limits.
   * Throws an error if the cookie is too large.
   */
  #validateSize(cookieString: string): void {
    if (cookieString.length > ReactiveCookieStorage.#MAX_COOKIE_SIZE) {
      throw new Error(
        `Cookie size (${cookieString.length} bytes) exceeds ${ReactiveCookieStorage.#MAX_COOKIE_SIZE} byte limit. ` +
          `Consider using localStorage for larger data or splitting across multiple stores.`
      );
    }
  }
}
