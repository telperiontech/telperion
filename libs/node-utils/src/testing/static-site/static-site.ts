import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, isAbsolute, join, relative, resolve, sep } from 'node:path';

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
  static readonly #NOT_FOUND: StaticSite.Answer = { status: 404, type: 'text/plain; charset=utf-8', body: Buffer.from('Not Found') };

  /**
   * The answer to a path that is not valid percent-encoding
   */
  static readonly #BAD_REQUEST: StaticSite.Answer = { status: 400, type: 'text/plain; charset=utf-8', body: Buffer.from('Bad Request') };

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
   * @param options The 404 page and extra content types
   */
  static serve(root: string, { notFound = '404/index.html', types = {} }: StaticSite.Options = {}): Promise<StaticSite> {
    const dir = resolve(root);
    const settings = { root: dir, notFound: join(dir, notFound), types: { ...StaticSite.#TYPES, ...types } };
    const server = createServer((request: IncomingMessage, response: ServerResponse) =>
      StaticSite.#answer(settings, request.url ?? '/').then(({ status, type, body }) => response.writeHead(status, { 'content-type': type, 'content-length': body.length }).end(body)),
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
   * The answer to a request URL: its path decoded, then the first of its file, its `index.html` and the 404 page
   * that exists inside the root, else a plain 404
   */
  static #answer({ root, notFound, types }: StaticSite.Settings, url: string): Promise<StaticSite.Answer> {
    return Promise.resolve(new URL(url, 'http://localhost').pathname)
      .then(decodeURIComponent)
      .then(
        path => {
          const file = join(root, path);
          const candidates = [
            { status: 200, file },
            { status: 200, file: join(file, 'index.html') },
            { status: 404, file: notFound },
          ].filter(candidate => StaticSite.#inside(root, candidate.file));

          return Promise.all(candidates.map(candidate => StaticSite.#read(candidate, types))).then(answers => answers.find(answer => answer !== undefined) ?? StaticSite.#NOT_FOUND);
        },
        () => StaticSite.#BAD_REQUEST,
      );
  }

  /**
   * A file's answer, or `undefined` when it is missing or a folder
   */
  static #read({ status, file }: { status: number; file: string }, types: Readonly<Record<string, string>>): Promise<StaticSite.Answer | undefined> {
    return readFile(file).then(
      body => ({ status, type: types[extname(file).toLowerCase()] ?? 'application/octet-stream', body }),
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
  }

  /**
   * One response
   */
  export interface Answer {
    readonly status: number;
    readonly type: string;
    readonly body: Buffer;
  }
}
