import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { type Browser, launch, type LaunchOptions, type Page } from 'puppeteer-core';
import { exhaustMap, firstValueFrom, throwError, timeout, timer } from 'rxjs';
import { filter, map } from 'rxjs/operators';

import { PageProblems } from './page-problems';
import { PageRequests } from './page-requests';

/**
 * A headless Chrome with one page, for end-to-end tests: it records what goes wrong in the page, knows when the page
 * has settled, keeps the files it saves, and leaves a screenshot of a test that failed.
 *
 * ```typescript
 * import { ChromeSession } from '@telperion/node-utils/testing/browser';
 * import { afterAll, beforeAll, beforeEach } from 'vitest';
 *
 * describe('the board', () => {
 *   const chrome = ChromeSession.use({
 *     hooks: { beforeAll, afterAll, beforeEach },
 *     output: 'e2e/output',
 *     ignore: ({ status }) => status === 401, // expected in this product
 *   });
 *
 *   it('opens', async () => {
 *     await chrome().goto(`${origin}/board`); // waits until the page has settled
 *
 *     expect(chrome().problems).toEqual([]);
 *   });
 * });
 * ```
 *
 * It starts the Chrome installed on the machine, or the one at the environment variable `CHROME_PATH`. Drive the page
 * with Puppeteer itself: {@link page} and {@link browser}.
 *
 * Requires `puppeteer-core` 26 or later and `rxjs` in your project.
 */
export class ChromeSession {
  /** How long {@link downloaded} waits, in ms */
  static readonly #DOWNLOAD_TIMEOUT = 20_000;

  /** How often {@link downloaded} looks, in ms */
  static readonly #DOWNLOAD_POLL = 100;

  readonly browser: Browser;
  readonly page: Page;

  readonly #problems: PageProblems;
  readonly #requests: PageRequests;
  readonly #downloads: string;

  private constructor(browser: Browser, page: Page, problems: PageProblems, requests: PageRequests, downloads: string) {
    this.browser = browser;
    this.page = page;
    this.#problems = problems;
    this.#requests = requests;
    this.#downloads = downloads;
  }

  /**
   * What went wrong in the page so far, a line each (see {@link PageProblems}). Empty it with `problems.splice(0)`.
   */
  get problems(): string[] {
    return this.#problems.list;
  }

  /**
   * Runs a Chrome for the tests of the calling `describe`: started before the first, closed after the last. When a
   * test fails, {@link report} saves what the page looked like.
   *
   * @returns The running session; call it inside hooks and tests
   */
  static use({ hooks, output, ...options }: ChromeSession.UseOptions): () => ChromeSession {
    const sessions: ChromeSession[] = [];

    hooks.beforeAll(async () => {
      sessions.push(await ChromeSession.launch(options));
    });
    hooks.afterAll(async () => {
      await Promise.all(sessions.splice(0).map(session => session.close()));
    });
    hooks.beforeEach(({ task, onTestFailed }) => {
      onTestFailed(async () => {
        await Promise.all(sessions.map(session => session.report(task.name, output)));
      });
    });

    return () => sessions[0] ?? ChromeSession.#notRunning();
  }

  /**
   * Starts a Chrome; {@link close} it afterwards
   */
  static async launch({ ignore, args = [], chromePath = process.env['CHROME_PATH'] }: ChromeSession.Options = {}): Promise<ChromeSession> {
    const downloads = await mkdtemp(join(tmpdir(), 'chrome-session-'));
    const chrome: LaunchOptions = chromePath ? { executablePath: chromePath } : { channel: 'chrome' };
    const browser = await launch({ ...chrome, headless: true, args: ['--no-first-run', ...args], downloadBehavior: { policy: 'allow', downloadPath: downloads } });
    const page = await browser.newPage();
    const problems = new PageProblems({ ignore });

    problems.watch(page);

    return new ChromeSession(browser, page, problems, await PageRequests.of(page), downloads);
  }

  /**
   * Opens an address and waits until the page has {@link settled}
   */
  async goto(url: string): Promise<void> {
    await this.page.goto(url, { waitUntil: 'domcontentloaded' });
    await this.settled();
  }

  /**
   * Loads the page again and waits until it has {@link settled}
   */
  async reload(): Promise<void> {
    await this.page.reload({ waitUntil: 'domcontentloaded' });
    await this.settled();
  }

  /**
   * Waits until no request of the page has waited for its answer for half a second. Unlike Puppeteer's
   * `networkidle0`, an open stream (e.g. server-sent events) does not count: it has its answer.
   *
   * @param limit How long to wait for that, in ms; 30 seconds by default
   * @throws Error that lists the requests still waiting
   */
  settled(limit?: number): Promise<void> {
    return this.#requests.settled(limit);
  }

  /**
   * Waits until the page has saved a file whose name ends so, whole
   *
   * @param ending e.g. `.csv`
   * @param limit How long to wait, in ms; 20 seconds by default
   * @returns The path of the file, which is gone after {@link close}
   */
  downloaded(ending: string, limit = ChromeSession.#DOWNLOAD_TIMEOUT): Promise<string> {
    return firstValueFrom(
      timer(0, ChromeSession.#DOWNLOAD_POLL).pipe(
        // Chrome adds `.crdownload` to the name until the file is whole
        exhaustMap(() => readdir(this.#downloads)),
        map(names => names.find(name => name.endsWith(ending))),
        filter(name => name !== undefined),
        map(name => join(this.#downloads, name)),
        timeout({ first: limit, with: () => throwError(() => new Error(`No file that ends with ${ending} was saved in ${limit} ms`)) }),
      ),
    );
  }

  /**
   * Saves a screenshot of the whole page (`.png`), and its address and {@link problems} (`.txt`), named after the time
   * and the test
   *
   * @param test The name of the test
   * @param folder Where to save them; made when it is missing
   */
  async report(test: string, folder: string): Promise<void> {
    const name = join(folder, `${new Date().toISOString().replaceAll(':', '-')} ${test.replaceAll(/[^\p{L}\p{N}_-]+/gu, '-').slice(0, 120)}`);

    await mkdir(folder, { recursive: true });
    await writeFile(`${name}.txt`, [`url: ${this.page.url()}`, ...this.problems, ''].join('\n'));
    // A page that crashed or shows a dialog has no picture; the text is there
    await this.page.screenshot({ path: `${name}.png`, fullPage: true }).catch(() => undefined);
  }

  /**
   * Closes Chrome and deletes the files it saved
   */
  async close(): Promise<void> {
    await this.browser.close();
    await rm(this.#downloads, { recursive: true, force: true, maxRetries: 5 });
  }

  static #notRunning(): never {
    throw new Error('Chrome is not running: ChromeSession.use() starts it in beforeAll');
  }
}

// eslint-disable-next-line @typescript-eslint/no-namespace -- the options belong to ChromeSession
export namespace ChromeSession {
  /**
   * Options of {@link ChromeSession.launch}
   */
  export interface Options extends PageProblems.Options {
    /** More command-line switches of Chrome, e.g. `--accept-lang=en` for tests that must not depend on the machine's language */
    readonly args?: readonly string[];
    /**
     * The Chrome to start
     *
     * @default the environment variable `CHROME_PATH`, else the Chrome installed on the machine
     */
    readonly chromePath?: string;
  }

  /**
   * What {@link ChromeSession.use} needs of the test framework; Vitest's own functions fit
   */
  export interface Hooks {
    readonly beforeAll: (work: () => Promise<void>) => unknown;
    readonly afterAll: (work: () => Promise<void>) => unknown;
    readonly beforeEach: (work: (context: { readonly task: { readonly name: string }; readonly onTestFailed: (work: () => Promise<void>) => void }) => void) => unknown;
  }

  /**
   * Options of {@link ChromeSession.use}
   */
  export interface UseOptions extends Options {
    /** `{ beforeAll, afterAll, beforeEach }` of Vitest */
    readonly hooks: Hooks;
    /** Where the screenshots and problems of failed tests go; add it to `.gitignore` */
    readonly output: string;
  }
}
