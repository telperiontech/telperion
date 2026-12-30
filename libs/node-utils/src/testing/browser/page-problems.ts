import type { ConsoleMessage, HTTPRequest, HTTPResponse, Page, RemoteException, WebWorker } from 'puppeteer-core';

/**
 * Something that went wrong in a page or worker while a test ran
 */
export interface PageProblem {
  /**
   * - `script`: an error nobody caught
   * - `console`: a line written with `console.error`, or by the browser itself (e.g. a blocked script)
   * - `request`: a request that got no answer
   * - `response`: an answer with a status of 400 or more
   */
  readonly kind: 'script' | 'console' | 'request' | 'response';
  /** What went wrong: the error's or the console's text, or the reason a request failed */
  readonly message: string;
  /** The address asked for, for `request` and `response` */
  readonly url?: string;
  /** The status, for `response` */
  readonly status?: number;
}

/**
 * The events of a page or worker the problems come from. Puppeteer types them per class; they carry the same values.
 */
interface ProblemSource {
  on(event: 'exception', handler: (exception: RemoteException) => void): unknown;
  on(event: 'console', handler: (message: ConsoleMessage) => void): unknown;
  on(event: 'requestfailed', handler: (request: HTTPRequest) => void): unknown;
  on(event: 'response', handler: (response: HTTPResponse) => void): unknown;
}

/**
 * Records what goes wrong in pages and workers while a test drives them: uncaught errors, console errors, failed
 * requests and error answers. A test that only looks at the screen passes over all of them.
 *
 * Not recorded: requests the page itself cut off (`net::ERR_ABORTED`, e.g. by leaving it), and a missing
 * `favicon.ico`, which the browser asks for on its own.
 *
 * `ChromeSession` has one for its page. Use it alone for pages and workers you open yourself:
 *
 * ```typescript
 * import { PageProblems } from '@telperion/node-utils/testing/browser';
 *
 * const problems = new PageProblems({ ignore: ({ status }) => status === 401 });
 * problems.watch(await browser.newPage());
 *
 * // … use the page …
 * expect(problems.list).toEqual([]);
 * ```
 *
 * Requires `puppeteer-core` 26 or later in your project.
 */
export class PageProblems {
  /**
   * The problems so far, each in one line, e.g. `response: 500 https://app.example.com/api/items`
   */
  readonly list: string[] = [];

  readonly #ignore: (problem: PageProblem) => boolean;

  constructor({ ignore = () => false }: PageProblems.Options = {}) {
    this.#ignore = ignore;
  }

  /**
   * Records the problems of a page (all its frames) or a worker from now on
   */
  watch(source: Page | WebWorker): void {
    const events = source as unknown as ProblemSource;

    events.on('exception', exception => this.#add({ kind: 'script', message: exception.text() }));
    events.on('console', message => this.#addAll([message].filter(PageProblems.#isError).map(line => ({ kind: 'console', message: line.text() }))));
    events.on('requestfailed', request => this.#add({ kind: 'request', message: request.failure()?.errorText ?? 'failed', url: request.url() }));
    events.on('response', response =>
      this.#addAll([response].filter(answer => answer.status() >= 400).map(answer => ({ kind: 'response', message: String(answer.status()), url: answer.url(), status: answer.status() }))),
    );
  }

  #add(problem: PageProblem): void {
    this.#addAll([problem]);
  }

  #addAll(problems: readonly PageProblem[]): void {
    this.list.push(
      ...problems
        .filter(problem => !PageProblems.#isNoise(problem) && !this.#ignore(problem))
        .map(({ kind, message, url }) => `${kind}: ${[message, url].filter(Boolean).join(' ')}`),
    );
  }

  /**
   * An error on the console, except the browser's line about a failed request, which has no address: the request is
   * recorded with it
   */
  static #isError(this: void, message: ConsoleMessage): boolean {
    return message.type() === 'error' && !message.text().startsWith('Failed to load resource');
  }

  static #isNoise({ kind, message, url = '' }: PageProblem): boolean {
    return (kind === 'request' && message === 'net::ERR_ABORTED') || (url !== '' && url.split(/[?#]/)[0].endsWith('/favicon.ico'));
  }
}

// eslint-disable-next-line @typescript-eslint/no-namespace -- the options belong to PageProblems
export namespace PageProblems {
  /**
   * Options of {@link PageProblems}
   */
  export interface Options {
    /**
     * Whether a problem is expected in this product, e.g. the 401 that sends people to the sign-in page
     *
     * @default none is
     */
    readonly ignore?: (problem: PageProblem) => boolean;
  }
}
