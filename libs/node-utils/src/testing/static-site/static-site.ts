import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, isAbsolute, join, posix, relative, resolve, sep } from 'node:path';

/**
 * A built static site (e.g. the `browser` folder of a prerendered Angular app) served on a free port of
 * `127.0.0.1`, for end-to-end tests of the build itself. It answers the way nginx does with
 * `try_files $uri $uri/index.html =404` and `error_page 404 /404/index.html`: a path is its file, else its
 * prerendered `index.html`, else the 404 page with status 404.
 *
 * ```typescript
 * import { StaticSite } from '@telperion/node-utils/testing/static-site';
 *
 * const site = await StaticSite.serve('dist/apps/site/browser');
 *
 * await page.goto(site.url('/pricing')); // dist/apps/site/browser/pricing/index.html
 * expect((await fetch(site.url('/missing'))).status).toBe(404); // 404/index.html
 * await site.close();
 * ```
 *
 * `headers` adds response headers, fixed ones or by the requested path, e.g. the Content-Security-Policy the real
 * server sends:
 *
 * ```typescript
 * const site = await StaticSite.serve('dist/apps/site/browser', {
 *   headers: path => ({ 'content-security-policy': path === '/checkout' ? checkoutPolicy : defaultPolicy }),
 * });
 * ```
 *
 * Files are read on every request, so a rebuild needs no restart. Every method is answered alike; paths outside the
 * root, e.g. `/..%2F..%2Fsecret`, are not served.
 */
export class StaticSite {
  /**
   * Content types by file extension; other files are `application/octet-stream`
   */
  static readonly #TYPES: Readonly<Record<string, string>> = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json',
    '.map': 'application/json',
    '.webmanifest': 'application/manifest+json',
    '.xml': 'application/xml',
    '.txt': 'text/plain; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.avif': 'image/avif',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.wasm': 'application/wasm',
  };

  /**
   * The answer when there is no 404 page
   */
  static readonly #NOT_FOUND: StaticSite.Answer = { status: 404, type: 'text/plain; charset=utf-8', headers: new Headers(), body: Buffer.from('Not Found') };

  /**
   * The answer to a path that is not valid percent-encoding
   */
  static readonly #BAD_REQUEST: StaticSite.Answer = { status: 400, type: 'text/plain; charset=utf-8', headers: new Headers(), body: Buffer.from('Bad Request') };

  /**
   * Where the site is served, e.g. `http://127.0.0.1:53124`
   */
  readonly origin: string;

  /**
   * The served folder, as an absolute path
   */
  readonly root: string;

  readonly #server: Server;

  private constructor(server: Server, root: string) {
    this.#server = server;
    this.root = root;
    this.origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  }

  /**
   * Serves a folder on a free port of `127.0.0.1`
   *
   * @param root The built site, e.g. `dist/apps/site/browser`
   * @param options The 404 page, extra content types and response headers
   */
  static serve(root: string, { notFound = '404/index.html', types = {}, headers = {} }: StaticSite.Options = {}): Promise<StaticSite> {
    const dir = resolve(root);
    const settings = {
      root: dir,
      notFound: join(dir, notFound),
      types: { ...StaticSite.#TYPES, ...types },
      headers: typeof headers === 'function' ? headers : () => headers,
    };
    const server = createServer((request: IncomingMessage, response: ServerResponse) =>
      StaticSite.#answer(settings, request.url ?? '/').then(({ status, type, headers, body }) =>
        response.setHeader('content-type', type).setHeaders(headers).setHeader('content-length', body.length).writeHead(status).end(body),
      ),
    ).listen(0, '127.0.0.1');

    return once(server, 'listening').then(() => new StaticSite(server, dir));
  }

  /**
   * The absolute URL of a path of the site
   *
   * @param path A path, e.g. `/pricing` or `/search?q=a`
   */
  url(path = '/'): string {
    return new URL(path, this.origin).href;
  }

  /**
   * Stops serving: closes the connections and the port; resolves once the server has closed
   */
  close(): Promise<void> {
    const closed = once(this.#server, 'close').then(() => undefined);

    this.#server.close();
    this.#server.closeAllConnections();

    return closed;
  }

  /**
   * The answer to a request URL: what its path finds, with the headers of that path; 400 when the path cannot be
   * decoded, 500 with the message when `headers` throws or returns an invalid header
   */
  static #answer(settings: StaticSite.Settings, url: string): Promise<StaticSite.Answer> {
    return Promise.resolve(url)
      .then(StaticSite.#path)
      .then(
        path =>
          StaticSite.#find(settings, path)
            .then(answer => ({ ...answer, headers: new Headers(settings.headers(path)) }))
            .catch(StaticSite.#failed),
        () => StaticSite.#BAD_REQUEST,
      );
  }

  /**
   * The answer when `headers` fails: its error as text
   */
  static #failed(error: unknown): StaticSite.Answer {
    return { status: 500, type: 'text/plain; charset=utf-8', headers: new Headers(), body: Buffer.from(String(error)) };
  }

  /**
   * The path of a request URL as nginx's `$uri` starts out: without the query, decoded, `..` and repeated slashes
   * resolved. Throws when it is not valid percent-encoding
   */
  static #path(url: string): string {
    return posix.normalize(decodeURIComponent(new URL(url.replace(/^\/+/, '/'), 'http://localhost').pathname));
  }

  /**
   * The first of a path's file, its `index.html` and the 404 page that exists inside the root, else a plain 404
   */
  static #find({ root, notFound, types }: StaticSite.Settings, path: string): Promise<StaticSite.Answer> {
    const file = join(root, path);
    const candidates = [
      { status: 200, file },
      { status: 200, file: join(file, 'index.html') },
      { status: 404, file: notFound },
    ].filter(candidate => StaticSite.#inside(root, candidate.file));

    return Promise.all(candidates.map(candidate => StaticSite.#read(candidate, types))).then(answers => answers.find(answer => answer !== undefined) ?? StaticSite.#NOT_FOUND);
  }

  /**
   * A file's answer, or `undefined` when it is missing or a folder
   */
  static #read({ status, file }: { status: number; file: string }, types: Readonly<Record<string, string>>): Promise<StaticSite.Answer | undefined> {
    return readFile(file).then(
      body => ({ status, type: types[extname(file).toLowerCase()] ?? 'application/octet-stream', headers: new Headers(), body }),
      () => undefined,
    );
  }

  /**
   * Whether a path is the root or inside it
   */
  static #inside(root: string, path: string): boolean {
    const rel = relative(root, path);

    return rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
  }
}

// eslint-disable-next-line @typescript-eslint/no-namespace -- the site's types belong to StaticSite
export namespace StaticSite {
  /**
   * Response headers by name, in any case
   */
  export type HeaderMap = Readonly<Record<string, string>>;

  /**
   * Options of {@link StaticSite.serve}
   */
  export interface Options {
    /**
     * The page answered with status 404, relative to the root; without it, a plain `Not Found`
     *
     * @default '404/index.html'
     */
    readonly notFound?: string;

    /**
     * Content types by file extension (with the dot, lower case), added to and overriding the built-in ones,
     * e.g. `{ '.md': 'text/markdown' }`
     */
    readonly types?: Readonly<Record<string, string>>;

    /**
     * Response headers, fixed or by the requested path: decoded, without the query, `..` and repeated slashes
     * resolved, a trailing slash kept (`/pricing`, not the `/pricing/index.html` it finds). The 404 page gets the
     * headers of the path that was asked for. They may override `content-type`, not `content-length`. When the
     * function throws, the answer is a 500 with the message
     */
    readonly headers?: HeaderMap | ((path: string) => HeaderMap);
  }

  /**
   * What {@link StaticSite.serve} resolved from its arguments
   */
  export interface Settings {
    /** The served folder, absolute */
    readonly root: string;
    /** The 404 page, absolute */
    readonly notFound: string;
    /** Content types by extension */
    readonly types: Readonly<Record<string, string>>;
    /** The response headers of a path */
    readonly headers: (path: string) => HeaderMap;
  }

  /**
   * One response
   */
  export interface Answer {
    readonly status: number;
    readonly type: string;
    /** The headers of `Options.headers`, which win over `type` */
    readonly headers: Headers;
    readonly body: Buffer;
  }
}
